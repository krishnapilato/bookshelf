-- Niente code: in un piccolo comune una prenotazione tiene da parte una copia libera per tre giorni, e basta.
-- Se le copie sono tutte fuori o già da parte, non si prenota: nessuno resta in lista d'attesa.
--
-- Da applicare dopo aver pubblicato sito e gestionale che conoscono la risposta 'taken'.
-- Non tocca i dati: se qualcuno fosse ancora in coda (pickup_by nullo) si ferma da sola, senza cambiare nulla.

alter table public.reservations alter column pickup_by set not null;
comment on column public.reservations.pickup_by is 'La copia è da parte fino a questa data.';
drop index public.reservations_queue;

-- ── Nessuno passa più avanti ─────────────────────────────────────────────────────────────────────────────

drop trigger reservations_promote on public.reservations;
drop function public.reservation_gone();

create or replace function public.loans_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform public.sync_due_back(old.book_id); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform public.sync_due_back(new.book_id); end if;
  return null;
end;
$$;

create or replace function public.copies_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.sync_due_back(new.id);
  return null;
end;
$$;

-- ── Prenotare ────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Tiene da parte una copia libera per tre giorni. Risponde { result, code }: result è 'ok', 'already' (questo
 * telefono ha già prenotato il libro), 'taken' (nessuna copia libera) o 'missing' (non è, o non è più, a catalogo).
 */
create or replace function public.reserve_book(p_book_id bigint, p_name text, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_copies int;
  v_code text;
begin
  -- La riga del libro bloccata: due richieste insieme non prendono la stessa copia.
  select copies into v_copies from public.books where id = p_book_id and status <> 'completing' for update;
  if not found then return jsonb_build_object('result', 'missing'); end if;
  if exists (
    select 1 from public.reservations
    where book_id = p_book_id
      and regexp_replace(phone, '\D', '', 'g') = regexp_replace(p_phone, '\D', '', 'g')
  ) then return jsonb_build_object('result', 'already'); end if;
  if v_copies <= (select count(*) from public.loans where book_id = p_book_id and returned_on is null)
               + (select count(*) from public.reservations where book_id = p_book_id)
    then return jsonb_build_object('result', 'taken'); end if;
  insert into public.reservations (book_id, name, phone, pickup_by)
    values (p_book_id, trim(p_name), trim(p_phone), public.library_today() + 3)
    returning code into v_code;
  return jsonb_build_object('result', 'ok', 'code', v_code);
end;
$$;

-- Il sito non la chiama più, e nessuno deve prenotare da una porta secondaria.
drop function public.reserve(bigint, text, text);
drop function public.promote_reservations(bigint);

/** Lo stato di una prenotazione per chi ne ha il codice: solo il libro e fino a quando, nessun dato personale. */
create or replace function public.reservation_status(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', r.code, 'title', b.title, 'authors', to_jsonb(b.authors), 'pickup_by', r.pickup_by)
  from public.reservations r join public.books b on b.id = r.book_id
  where r.code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
$$;

-- ── Rinnovare ────────────────────────────────────────────────────────────────────────────────────────────

/** Rinnova di altri giorni, al massimo due volte. Una prenotazione ha già la sua copia: non blocca le altre. */
create or replace function public.renew_loan(p_loan bigint, p_days int default 30) returns date
language plpgsql security invoker set search_path = '' as $$
declare
  v_loan public.loans;
  v_due date;
begin
  select * into v_loan from public.loans where id = p_loan and returned_on is null for update;
  if not found then raise exception 'no_loan'; end if;
  if v_loan.renewals >= 2 then raise exception 'too_many_renewals'; end if;
  update public.loans
    set due_on = greatest(due_on, public.library_today()) + p_days, renewals = renewals + 1
    where id = p_loan returning due_on into v_due;
  return v_due;
end;
$$;

-- ── Consegnare ───────────────────────────────────────────────────────────────────────────────────────────

/**
 * La prenotazione ritirata diventa un prestito. Chi la ritira si riconosce da nome e telefono insieme: in famiglia
 * il numero è spesso lo stesso, e il prestito deve restare a chi l'ha preso.
 */
create or replace function public.hand_over(p_reservation bigint) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_reservation public.reservations;
  v_reader bigint;
begin
  select * into v_reservation from public.reservations where id = p_reservation;
  if not found then return false; end if;
  select id into v_reader from public.readers
    where lower(name) = lower(v_reservation.name)
      and regexp_replace(coalesce(phone, ''), '\D', '', 'g') = regexp_replace(v_reservation.phone, '\D', '', 'g')
    order by id limit 1;
  if v_reader is null then
    insert into public.readers (name, phone) values (v_reservation.name, v_reservation.phone)
      returning id into v_reader;
  end if;
  insert into public.loans (book_id, reader_id, due_on)
    values (v_reservation.book_id, v_reader, public.library_today() + 30);
  delete from public.reservations where id = v_reservation.id;
  return true;
end;
$$;
