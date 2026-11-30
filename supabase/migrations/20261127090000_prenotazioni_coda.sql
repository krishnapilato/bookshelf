-- Prenotazioni a 360 gradi.
--
--   · Coda: più lettori possono prenotare lo stesso libro, in ordine di arrivo (una volta sola per telefono).
--   · Una prenotazione "pronta" (pickup_by valorizzato) tiene da parte una copia per tre giorni. Quando una copia
--     si libera (rientro, ritiro scaduto, annullamento, copie in più) il primo in coda diventa pronto da solo.
--   · Ogni prenotazione ha un codice: il lettore la segue e la annulla dal sito, senza dare altri dati.
--   · notified_at: quando il personale ha avvisato il lettore che il libro è pronto.
--   · I ritiri non fatti scadono da soli a mezzanotte; i dati si cancellano comunque dopo 90 giorni.
--   · Prestiti: reminded_on ricorda l'ultimo sollecito per un ritardo.

-- ── Codice e coda ────────────────────────────────────────────────────────────────────────────────────────

/** Otto caratteri facili da dettare al telefono: niente 0/O, 1/I/L. */
create function public.reservation_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(8);
  v_code text := '';
begin
  for i in 0..7 loop
    v_code := v_code || substr(v_alphabet, 1 + get_byte(v_bytes, i) % 31, 1);
  end loop;
  return v_code;
end;
$$;

revoke execute on function public.reservation_code() from public, anon, authenticated;

alter table public.reservations drop constraint reservations_book_id_key;
alter table public.reservations
  add column code text not null unique default public.reservation_code() check (code ~ '^[A-Z2-9]{8}$'),
  add column notified_at timestamptz;

create index reservations_queue on public.reservations (book_id, created_at, id);
-- La stessa persona non si mette due volte in coda per lo stesso libro.
create unique index reservations_once on public.reservations (book_id, (regexp_replace(phone, '\D', '', 'g')));

comment on column public.reservations.pickup_by is
  'Pronta: la copia è da parte fino a questa data. Null: in coda, aspetta che una copia si liberi.';

-- ── Chi passa avanti ─────────────────────────────────────────────────────────────────────────────────────

/** Le copie libere (né in prestito né tenute da parte) vanno ai primi della coda, per tre giorni. */
create function public.promote_reservations(p_book bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_free int;
begin
  select b.copies
         - (select count(*) from public.loans l where l.book_id = b.id and l.returned_on is null)
         - (select count(*) from public.reservations r where r.book_id = b.id and r.pickup_by is not null)
    into v_free
    from public.books b where b.id = p_book for update;
  if coalesce(v_free, 0) <= 0 then return; end if;
  update public.reservations set pickup_by = public.library_today() + 3, notified_at = null
    where id in (
      select id from public.reservations
      where book_id = p_book and pickup_by is null
      order by created_at, id limit v_free
    );
end;
$$;

create or replace function public.loans_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.sync_due_back(old.book_id);
    perform public.promote_reservations(old.book_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then perform public.sync_due_back(new.book_id); end if;
  return null;
end;
$$;

create or replace function public.copies_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.sync_due_back(new.id);
  perform public.promote_reservations(new.id);
  return null;
end;
$$;

create function public.reservation_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.pickup_by is not null then perform public.promote_reservations(old.book_id); end if;
  return null;
end;
$$;

create trigger reservations_promote after delete on public.reservations
  for each row execute function public.reservation_gone();

revoke execute on function public.promote_reservations(bigint), public.reservation_gone() from public, anon, authenticated;

-- ── Prenotare ────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Mette in coda (o subito da parte, se c'è una copia libera). Risponde { result, code }: result è 'ok',
 * 'already' (questo telefono è già in coda per il libro) o 'missing' (non è, o non è più, a catalogo).
 */
create function public.reserve_book(p_book_id bigint, p_name text, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
begin
  perform 1 from public.books where id = p_book_id and status <> 'completing' for update;
  if not found then return jsonb_build_object('result', 'missing'); end if;
  insert into public.reservations (book_id, name, phone) values (p_book_id, trim(p_name), trim(p_phone))
    on conflict do nothing
    returning code into v_code;
  if v_code is null then return jsonb_build_object('result', 'already'); end if;
  perform public.promote_reservations(p_book_id);
  return jsonb_build_object('result', 'ok', 'code', v_code);
end;
$$;

revoke execute on function public.reserve_book(bigint, text, text) from public;
grant execute on function public.reserve_book(bigint, text, text) to anon, authenticated;

-- Il sito pubblico già online chiama ancora reserve(): resta finché non arriva la versione nuova.
create or replace function public.reserve(p_book_id bigint, p_name text, p_phone text) returns text
language sql security definer set search_path = '' as $$
  select case r->>'result' when 'already' then 'taken' else r->>'result' end
  from (select public.reserve_book(p_book_id, p_name, p_phone) as r) s;
$$;

/**
 * Lo stato di una prenotazione per chi ne ha il codice: solo il libro e la coda, nessun dato personale.
 * Null se il codice non c'è più (libro ritirato, prenotazione annullata o scaduta).
 */
create function public.reservation_status(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'code', r.code,
    'title', b.title,
    'authors', to_jsonb(b.authors),
    'pickup_by', r.pickup_by,
    'due_back', b.due_back,
    'created_at', r.created_at,
    'position', case when r.pickup_by is null then 1 + (
      select count(*) from public.reservations q
      where q.book_id = r.book_id and q.pickup_by is null and (q.created_at, q.id) < (r.created_at, r.id)
    ) end
  )
  from public.reservations r join public.books b on b.id = r.book_id
  where r.code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
$$;

/** Il lettore rinuncia: la copia, se era da parte, passa al prossimo in coda. */
create function public.cancel_reservation(p_code text) returns boolean
language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.reservations where code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'))
    returning id
  )
  select exists (select 1 from gone);
$$;

revoke execute on function public.reservation_status(text), public.cancel_reservation(text) from public;
grant execute on function public.reservation_status(text), public.cancel_reservation(text) to anon, authenticated;

-- ── Al banco ─────────────────────────────────────────────────────────────────────────────────────────────

/** Presta al banco: le copie tenute da parte per chi ha prenotato non si toccano. */
create or replace function public.lend(p_book bigint, p_reader bigint, p_days int default 30) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  v_copies int;
  v_busy int;
  v_loan bigint;
begin
  if p_days not between 1 and 120 then raise exception 'bad_days'; end if;
  select copies into v_copies from public.books where id = p_book for update;
  if not found then raise exception 'no_book'; end if;
  select (select count(*) from public.loans where book_id = p_book and returned_on is null)
       + (select count(*) from public.reservations where book_id = p_book and pickup_by is not null)
    into v_busy;
  if v_busy >= v_copies then raise exception 'no_copies'; end if;
  insert into public.loans (book_id, reader_id, due_on)
    values (p_book, p_reader, public.library_today() + p_days)
    returning id into v_loan;
  return v_loan;
end;
$$;

/**
 * Il lettore ritira la sua prenotazione pronta: diventa (o resta) un lettore registrato, il prestito usa la
 * copia tenuta da parte e la prenotazione si chiude. Il lettore si riconosce dal telefono.
 */
drop function public.hand_over(bigint);
create function public.hand_over(p_reservation bigint) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_reservation public.reservations;
  v_reader bigint;
begin
  select * into v_reservation from public.reservations where id = p_reservation and pickup_by is not null;
  if not found then return false; end if;
  v_reader := v_reservation.reader_id;
  if v_reader is null then
    select id into v_reader from public.readers
      where regexp_replace(coalesce(phone, ''), '\D', '', 'g') = regexp_replace(v_reservation.phone, '\D', '', 'g')
      order by id limit 1;
  end if;
  if v_reader is null then
    insert into public.readers (name, phone) values (v_reservation.name, v_reservation.phone)
      returning id into v_reader;
  end if;
  -- Prima il prestito, poi via la prenotazione: così la sua copia non passa a qualcun altro nel mezzo.
  insert into public.loans (book_id, reader_id, due_on)
    values (v_reservation.book_id, v_reader, public.library_today() + 30);
  delete from public.reservations where id = v_reservation.id;
  return true;
end;
$$;

revoke execute on function public.hand_over(bigint) from public, anon;
grant execute on function public.hand_over(bigint) to authenticated;

-- Il personale segna quando ha avvisato il lettore (prenotazione pronta).
grant update (notified_at) on public.reservations to authenticated;

-- Sollecito per un ritardo.
alter table public.loans add column reminded_on date;
grant update (reminded_on) on public.loans to authenticated;

-- ── Ogni notte ───────────────────────────────────────────────────────────────────────────────────────────

-- I ritiri non fatti scadono: la copia passa al prossimo in coda (trigger).
select cron.schedule(
  'dorso-ritiri-scaduti',
  '5 0 * * *',
  $$delete from public.reservations where pickup_by < public.library_today()$$
);

-- Chi aspetta in coda può aspettare a lungo (prestiti e rinnovi): i dati restano al massimo 90 giorni.
select cron.unschedule('dorso-cancella-prenotazioni-vecchie');
select cron.schedule(
  'dorso-cancella-prenotazioni-vecchie',
  '15 3 * * *',
  $$delete from public.reservations where created_at < now() - interval '90 days'$$
);
