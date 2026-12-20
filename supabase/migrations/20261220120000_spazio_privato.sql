-- Lo spazio dei privati: profili con un @username, i loro libri e i cataloghi che si aprono a vicenda.
--
-- Sta tutto in uno schema a parte, che l'API di Supabase non espone, e non legge né cambia nulla della biblioteca:
-- per toglierlo bastano "drop schema personal cascade" e le funzioni personal_* qui sotto.
--
-- Un privato non è un utente di Supabase Auth: quel ruolo (authenticated) è del gestionale. Come un telefono
-- associato ha un gettone suo, di cui qui resta solo l'impronta SHA-256, e lo ottiene con la passkey. Tutto passa
-- dalla funzione supabase/functions/personal, l'unica che può chiamare le funzioni personal_* (ruolo service_role).

create schema personal;

-- ── Tabelle ──────────────────────────────────────────────────────────────────────────────────────────────

create table personal.profiles (
  id           uuid primary key,
  -- Le stesse regole dell'app (isUsername in Personal.kt).
  username     text not null unique check (username ~ '^[a-z]{3,20}$'),
  -- Se chi cerca il nome lo trova. Di base no.
  discoverable boolean not null default false,
  -- Facoltativa, solo per rientrare senza passkey: non la vede nessun altro.
  email        text check (char_length(email) <= 254 and email ~ '^[a-z0-9._%+-]+@([a-z0-9-]+\.)+[a-z]{2,}$'),
  created_at   timestamptz not null default now()
);

create table personal.passkeys (
  id         text primary key check (char_length(id) <= 1400),
  profile    uuid not null references personal.profiles on delete cascade,
  public_key text not null,
  counter    bigint not null,
  created_at timestamptz not null default now()
);
create index passkeys_profile on personal.passkeys (profile);

create table personal.sessions (
  token_hash   text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  profile      uuid not null references personal.profiles on delete cascade,
  last_seen_at timestamptz not null default now()
);
create index sessions_profile on personal.sessions (profile);

-- Il numero a caso che una passkey deve firmare: vale cinque minuti e una volta sola.
create table personal.challenges (
  challenge  text primary key,
  -- Il profilo che nascerà, per un'iscrizione; null per chi rientra.
  profile    uuid,
  expires_at timestamptz not null default now() + interval '5 minutes'
);

-- Quante richieste ha fatto qualcuno in un minuto. L'indirizzo arriva già come impronta e resta dieci minuti.
create table personal.attempts (
  who    text,
  minute timestamptz,
  count  int not null default 1,
  primary key (who, minute)
);

create table personal.books (
  id        bigint generated always as identity primary key,
  owner     uuid not null references personal.profiles on delete cascade,
  isbn      text check (isbn ~ '^\d{13}$'),
  title     text not null check (char_length(title) between 1 and 200 and title !~ '[[:cntrl:]]'),
  authors   text[] not null check (
    cardinality(authors) <= 10
    and char_length(array_to_string(authors, '')) <= 1000
    and array_to_string(authors, '') !~ '[[:cntrl:]]'
  ),
  publisher text check (char_length(publisher) between 1 and 120 and publisher !~ '[[:cntrl:]]'),
  year      int check (year between 1450 and 2100),
  pages     int check (pages between 1 and 20000),
  genre     text check (char_length(genre) between 1 and 40 and genre !~ '[[:cntrl:]]'),
  copies    int not null default 1 check (copies between 1 and 99),
  added_at  timestamptz not null default now(),
  unique (owner, isbn)
);

-- Un catalogo aperto da "giver" a "receiver", che può solo guardarlo. Tutto, anche ciò che si aggiungerà, o solo
-- i libri di share_books.
create table personal.shares (
  id       bigint generated always as identity primary key,
  giver    uuid not null references personal.profiles on delete cascade,
  receiver uuid not null references personal.profiles on delete cascade,
  whole    boolean not null,
  unique (giver, receiver),
  check (giver <> receiver)
);
create index shares_receiver on personal.shares (receiver);

create table personal.share_books (
  share bigint references personal.shares on delete cascade,
  book  bigint references personal.books on delete cascade,
  primary key (share, book)
);
create index share_books_book on personal.share_books (book);

-- Nessuna regola RLS, quindi nessuno tranne service_role: vale anche se un giorno lo schema venisse esposto.
alter table personal.profiles enable row level security;
alter table personal.passkeys enable row level security;
alter table personal.sessions enable row level security;
alter table personal.challenges enable row level security;
alter table personal.attempts enable row level security;
alter table personal.books enable row level security;
alter table personal.shares enable row level security;
alter table personal.share_books enable row level security;

grant usage on schema personal to service_role;
grant select, insert, update, delete on all tables in schema personal to service_role;

-- ── Entrare e uscire ─────────────────────────────────────────────────────────────────────────────────────

/** Conta una richiesta di p_who e dice se in questo minuto è ancora entro p_max. */
create function public.personal_allow(p_who text, p_max int) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_count int;
begin
  delete from personal.attempts where minute < now() - interval '10 minutes';
  insert into personal.attempts as a (who, minute) values (p_who, date_trunc('minute', now()))
    on conflict (who, minute) do update set count = a.count + 1
    returning count into v_count;
  return v_count <= p_max;
end;
$$;

/** Un nome che si può prendere: scritto bene e di nessuno. */
create function public.personal_is_free(p_username text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce(p_username ~ '^[a-z]{3,20}$', false)
    and not exists (select 1 from personal.profiles where username = p_username);
$$;

create function public.personal_add_challenge(p_challenge text, p_profile uuid) returns void
language sql security invoker set search_path = '' as $$
  delete from personal.challenges where expires_at < now();
  insert into personal.challenges (challenge, profile) values (p_challenge, p_profile);
$$;

/** Consuma un numero da firmare: {"profile": …}, o null se è scaduto, già usato o mai dato. */
create function public.personal_use_challenge(p_challenge text) returns jsonb
language sql security invoker set search_path = '' as $$
  with used as (delete from personal.challenges where challenge = p_challenge returning profile, expires_at)
  select jsonb_build_object('profile', profile) from used where expires_at > now();
$$;

/** Il profilo, la sua passkey e il primo gettone, insieme. False se nel frattempo il nome è stato preso. */
create function public.personal_create(
  p_profile uuid, p_username text, p_discoverable boolean, p_email text,
  p_passkey text, p_public_key text, p_counter bigint, p_token_hash text
) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  -- shortcut: un tetto fisso, perché iscrizioni a raffica non riempiano il database della biblioteca; da alzare
  -- quando duecento iscritti al giorno saranno persone vere.
  if (select count(*) from personal.profiles where created_at > now() - interval '1 day') >= 200 then
    raise exception 'too_many_profiles' using errcode = '54000';
  end if;
  insert into personal.profiles (id, username, discoverable, email)
    values (p_profile, p_username, coalesce(p_discoverable, false), nullif(trim(p_email), ''))
    on conflict (username) do nothing;
  if not found then return false; end if;
  insert into personal.passkeys (id, profile, public_key, counter)
    values (p_passkey, p_profile, p_public_key, p_counter);
  insert into personal.sessions (token_hash, profile) values (p_token_hash, p_profile);
  return true;
end;
$$;

create function public.personal_passkey(p_passkey text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('publicKey', public_key, 'counter', counter) from personal.passkeys where id = p_passkey;
$$;

/** Un gettone nuovo per chi ha appena firmato con questa passkey. */
create function public.personal_sign_in(p_passkey text, p_counter bigint, p_token_hash text) returns void
language sql security invoker set search_path = '' as $$
  delete from personal.sessions where last_seen_at < now() - interval '90 days';
  with used as (update personal.passkeys set counter = p_counter where id = p_passkey returning profile)
  insert into personal.sessions (token_hash, profile) select p_token_hash, profile from used;
$$;

/** Di chi è un gettone; null se non vale, o se non si usa da novanta giorni. */
create function public.personal_session(p_token_hash text) returns uuid
language sql security invoker set search_path = '' as $$
  update personal.sessions set last_seen_at = now()
    where token_hash = p_token_hash and last_seen_at > now() - interval '90 days'
    returning profile;
$$;

create function public.personal_sign_out(p_token_hash text) returns void
language sql security invoker set search_path = '' as $$
  delete from personal.sessions where token_hash = p_token_hash;
$$;

-- ── Profilo ──────────────────────────────────────────────────────────────────────────────────────────────

create function public.personal_update(p_profile uuid, p_discoverable boolean, p_email text) returns void
language sql security invoker set search_path = '' as $$
  update personal.profiles set discoverable = p_discoverable, email = nullif(trim(p_email), '') where id = p_profile;
$$;

/** Stessa persona, stessi libri e condivisioni, un altro nome. False se è già di qualcuno. */
create function public.personal_rename(p_profile uuid, p_username text) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update personal.profiles set username = p_username where id = p_profile;
  return true;
exception when unique_violation then
  return false;
end;
$$;

/** Cancella per sempre la persona e tutto ciò che è suo (on delete cascade). */
create function public.personal_delete(p_profile uuid) returns void
language sql security invoker set search_path = '' as $$
  delete from personal.profiles where id = p_profile;
$$;

/** Chi si fa trovare e ha un nome che comincia così; mai chi cerca. */
create function public.personal_find(p_profile uuid, p_starts text) returns text[]
language sql stable security invoker set search_path = '' as $$
  select array(
    select username from personal.profiles
    where discoverable and id <> p_profile and p_starts <> '' and starts_with(username, p_starts)
    order by username limit 10
  );
$$;

-- ── Libri e condivisioni ─────────────────────────────────────────────────────────────────────────────────

/**
 * Tutto ciò che una persona può vedere: il suo profilo, i suoi libri (owner null), quelli che altri le hanno aperto
 * (owner il loro nome) e le condivisioni nei due sensi. È l'unico punto che decide chi vede che cosa.
 */
create function public.personal_space(p_profile uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  -- shortcut: tutto in una risposta sola; da dividere in pagine quando i cataloghi passeranno qualche migliaio di libri.
  select jsonb_build_object(
    'profile', jsonb_build_object('username', me.username, 'discoverable', me.discoverable, 'email', me.email),
    'books', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', b.id, 'isbn', b.isbn, 'title', b.title, 'authors', b.authors, 'publisher', b.publisher,
        'year', b.year, 'pages', b.pages, 'genre', b.genre, 'copies', b.copies, 'addedAt', b.added_at,
        'owner', case when b.owner <> me.id then o.username end
      ) order by b.id), '[]')
      from personal.books b join personal.profiles o on o.id = b.owner
      where b.owner = me.id or exists (
        select 1 from personal.shares s
        where s.giver = b.owner and s.receiver = me.id
          and (s.whole or exists (select 1 from personal.share_books x where x.share = s.id and x.book = b.id))
      )
    ),
    'shares', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'person', o.username, 'given', s.giver = me.id,
        'books', case when not s.whole then
          to_jsonb(array(select x.book from personal.share_books x where x.share = s.id order by x.book))
        end
      ) order by s.id), '[]')
      from personal.shares s
      join personal.profiles o on o.id = case when s.giver = me.id then s.receiver else s.giver end
      where me.id in (s.giver, s.receiver)
    )
  )
  from personal.profiles me where me.id = p_profile;
$$;

/** Aggiunge un libro, o una copia in più se la persona ha già quell'ISBN: {"bookId": …, "addedCopy": …}. */
create function public.personal_add_book(p_profile uuid, p_book jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_saved personal.books;
begin
  -- shortcut: un tetto per persona, perché nessuno riempia il database della biblioteca; da alzare se serve.
  if (select count(*) from personal.books where owner = p_profile) >= 5000 then
    raise exception 'too_many_books' using errcode = '54000';
  end if;
  insert into personal.books as b (owner, isbn, title, authors, publisher, year, pages, genre)
    values (
      p_profile, nullif(p_book ->> 'isbn', ''), trim(p_book ->> 'title'),
      array(select trim(a) from jsonb_array_elements_text(p_book -> 'authors') a where trim(a) <> ''),
      nullif(trim(p_book ->> 'publisher'), ''), (p_book ->> 'year')::int, (p_book ->> 'pages')::int,
      nullif(trim(p_book ->> 'genre'), '')
    )
    on conflict (owner, isbn) do update set copies = least(b.copies + 1, 99)
    returning * into v_saved;
  return jsonb_build_object('bookId', v_saved.id, 'addedCopy', v_saved.copies > 1);
end;
$$;

/** "Annulla" subito dopo: toglie la copia aggiunta, o il libro appena creato. */
create function public.personal_undo(p_profile uuid, p_book bigint, p_added_copy boolean) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  -- Senza una risposta chiara si toglie una copia, mai il libro intero.
  if p_added_copy is distinct from false then
    update personal.books set copies = copies - 1 where id = p_book and owner = p_profile and copies > 1;
  else
    delete from personal.books where id = p_book and owner = p_profile;
  end if;
  return found;
end;
$$;

/**
 * Apre a p_person i libri p_books, o tutti se null, al posto di ciò che poteva vedere prima. False se quel nome non
 * c'è o non si fa trovare; chi ha già una condivisione con me lo conosco, quindi vale anche se si è nascosto dopo.
 */
create function public.personal_share(p_profile uuid, p_person text, p_books bigint[]) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_receiver uuid;
  v_share bigint;
begin
  select id into v_receiver from personal.profiles p
    where username = p_person and id <> p_profile and (discoverable or exists (
      select 1 from personal.shares where (giver, receiver) in ((p_profile, p.id), (p.id, p_profile))
    ));
  if not found then return false; end if;
  insert into personal.shares (giver, receiver, whole) values (p_profile, v_receiver, p_books is null)
    on conflict (giver, receiver) do update set whole = excluded.whole
    returning id into v_share;
  delete from personal.share_books where share = v_share;
  -- Solo libri di chi condivide: gli altri si ignorano, come uno eliminato un attimo prima.
  insert into personal.share_books (share, book)
    select v_share, id from personal.books where owner = p_profile and id = any (p_books);
  return true;
end;
$$;

/** La chiude chi l'ha aperta o chi la riceve. */
create function public.personal_stop(p_profile uuid, p_share bigint) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  delete from personal.shares where id = p_share and p_profile in (giver, receiver);
  return found;
end;
$$;

-- ── Permessi ─────────────────────────────────────────────────────────────────────────────────────────────

-- Supabase dà ogni funzione nuova di public a tutti: queste restano solo al server.
do $$
declare
  f regprocedure;
begin
  for f in select oid from pg_proc where pronamespace = 'public'::regnamespace and starts_with(proname, 'personal_') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;
