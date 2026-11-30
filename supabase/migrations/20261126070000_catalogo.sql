-- Dorso: il catalogo della biblioteca.
--
-- Chi scrive cosa:
--   · l'app Android registra i libri passando dal proxy Go, che usa la chiave segreta (salta le regole RLS);
--   · il personale, dal gestionale, corregge i libri e gestisce prestiti e prenotazioni (regole "staff");
--   · il sito pubblico e l'app leggono il catalogo con la chiave pubblica; i lettori prenotano solo con reserve().
-- Le prenotazioni contengono nome e telefono: le leggono solo il personale e chi le cancella dopo 30 giorni.

create extension if not exists pg_cron;

-- ── Libri ────────────────────────────────────────────────────────────────────────────────────────────────

create type public.book_status as enum (
  'completing', -- appena registrato: il proxy sta completando i dati dalle fonti
  'ready',      -- completo
  'to_check'    -- le fonti non concordano: il personale lo controlla nel gestionale
);

create table public.books (
  id          bigint generated always as identity primary key,
  isbn        text unique check (isbn ~ '^\d{13}$'),
  title       text not null check (char_length(title) between 1 and 200),
  authors     text[] not null default '{}' check (cardinality(authors) <= 10),
  publisher   text check (char_length(publisher) between 1 and 120),
  year        int check (year between 1450 and 2100),
  pages       int check (pages between 1 and 20000),
  subjects    text[] not null default '{}' check (cardinality(subjects) <= 20),
  copies      int not null default 1 check (copies between 1 and 99),
  status      public.book_status not null default 'completing',
  -- Il genere lo sceglie la biblioteca: le fonti danno soggetti troppo vari per un filtro.
  genre       text check (genre in ('Narrativa', 'Storia', 'Natura', 'Cucina', 'Tradizioni')),
  recommended boolean not null default false,
  -- Se il libro è in prestito, quando deve tornare.
  due_back    date,
  added_at    timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.books is 'Il catalogo. Solo metadati testuali: mai immagini o copertine.';

create index books_added_at on public.books (added_at desc);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger books_touch before update on public.books
  for each row execute function public.touch_updated_at();

-- ── Personale ────────────────────────────────────────────────────────────────────────────────────────────

-- Gli account li crea la biblioteca dalla dashboard di Supabase; questa tabella dice chi è del personale.
create table public.staff (
  user_id    uuid primary key references auth.users on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  role       text not null default 'Bibliotecario' check (role in ('Amministratore', 'Bibliotecario')),
  created_at timestamptz not null default now()
);

create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()));
$$;

revoke execute on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

-- ── Prenotazioni ─────────────────────────────────────────────────────────────────────────────────────────

create table public.reservations (
  id         bigint generated always as identity primary key,
  -- Una prenotazione per libro, come al banco.
  book_id    bigint not null unique references public.books on delete cascade,
  name       text not null check (char_length(name) between 3 and 80),
  phone      text not null check (phone ~ '^\+?[0-9 ./-]{9,24}$'),
  created_at timestamptz not null default now(),
  -- Entro quando ritirarlo; null se il libro è in prestito e il lettore va chiamato al rientro.
  pickup_by  date
);

comment on table public.reservations is 'Dati personali: cancellati dopo 30 giorni (informativa privacy del sito).';

-- Il giorno "di oggi" è quello della biblioteca, non quello del server.
create function public.library_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Europe/Rome')::date;
$$;

/**
 * Prenota un libro: l'unica scrittura concessa a chi non è del personale. Risponde
 * 'ok', 'taken' (ha già una prenotazione) o 'missing' (non è, o non è più, a catalogo).
 */
create function public.reserve(p_book_id bigint, p_name text, p_phone text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_due date;
begin
  select due_back into v_due from public.books where id = p_book_id and status <> 'completing';
  if not found then return 'missing'; end if;
  insert into public.reservations (book_id, name, phone, pickup_by)
    values (p_book_id, trim(p_name), trim(p_phone),
            case when v_due is null then public.library_today() + 3 end)
    on conflict (book_id) do nothing;
  return case when found then 'ok' else 'taken' end;
end;
$$;

revoke execute on function public.reserve(bigint, text, text) from public;
grant execute on function public.reserve(bigint, text, text) to anon, authenticated;

/** Il lettore ritira il libro prenotato: parte il prestito di 30 giorni e la prenotazione si chiude. */
create function public.hand_over(p_book_id bigint) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.reservations where book_id = p_book_id;
  if not found then return false; end if;
  update public.books set due_back = public.library_today() + 30
    where id = p_book_id and due_back is null;
  if not found then raise exception 'book_on_loan'; end if;
  return true;
end;
$$;

revoke execute on function public.hand_over(bigint) from public, anon;
grant execute on function public.hand_over(bigint) to authenticated;

-- Ogni notte: via le prenotazioni più vecchie di 30 giorni.
select cron.schedule(
  'dorso-cancella-prenotazioni-vecchie',
  '15 3 * * *',
  $$delete from public.reservations where created_at < now() - interval '30 days'$$
);

-- ── Regole di accesso ────────────────────────────────────────────────────────────────────────────────────

alter table public.books enable row level security;
alter table public.staff enable row level security;
alter table public.reservations enable row level security;

-- Il catalogo è pubblico (anche i libri ancora da completare: l'app Android li mostra mentre arrivano).
create policy "catalogo pubblico" on public.books
  for select to anon, authenticated using (true);
create policy "il personale corregge i libri" on public.books
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "il personale toglie i libri" on public.books
  for delete to authenticated using ((select public.is_staff()));

create policy "il personale vede il personale" on public.staff
  for select to authenticated using ((select public.is_staff()));

create policy "il personale vede le prenotazioni" on public.reservations
  for select to authenticated using ((select public.is_staff()));
create policy "il personale prenota per i lettori" on public.reservations
  for insert to authenticated with check ((select public.is_staff()));
create policy "il personale chiude le prenotazioni" on public.reservations
  for delete to authenticated using ((select public.is_staff()));

-- Permessi espliciti, oltre alle regole: chi non è autenticato legge il catalogo e prenota solo con reserve().
revoke all on public.books, public.reservations, public.staff from anon, authenticated;
grant select on public.books to anon, authenticated;
grant delete on public.books to authenticated;
-- Le colonne che arrivano dalle fonti le scrive il proxy; il personale corregge solo queste.
grant update (title, authors, publisher, year, genre, recommended, due_back, copies, status)
  on public.books to authenticated;
grant select, insert, delete on public.reservations to authenticated;
grant select on public.staff to authenticated;

-- ── Tempo reale ──────────────────────────────────────────────────────────────────────────────────────────

-- Il gestionale e l'app si aggiornano da soli; le prenotazioni arrivano solo al personale (RLS).
alter publication supabase_realtime add table public.books, public.reservations;
