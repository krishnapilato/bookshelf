-- Lettori e prestiti veri. Un libro con più copie può essere in prestito a più persone insieme.
-- `books.due_back` (che il sito pubblico e l'app già leggono) ora lo calcola il database dai prestiti: è la
-- prima scadenza quando tutte le copie sono fuori, altrimenti null ("disponibile"). Lettori e prestiti sono
-- dati personali: li vede solo il personale.

create table public.readers (
  id         bigint generated always as identity primary key,
  card       text generated always as ('T' || lpad(id::text, 5, '0')) stored unique,
  name       text not null check (char_length(name) between 2 and 80),
  phone      text check (phone ~ '^\+?[0-9 ./-]{9,24}$'),
  email      text check (char_length(email) <= 120 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notes      text not null default '' check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);

create table public.loans (
  id          bigint generated always as identity primary key,
  book_id     bigint not null references public.books on delete cascade,
  reader_id   bigint not null references public.readers on delete cascade,
  started_on  date not null default public.library_today(),
  due_on      date not null,
  returned_on date,
  renewals    int not null default 0 check (renewals between 0 and 5),
  check (due_on >= started_on and (returned_on is null or returned_on >= started_on))
);

create index loans_book_active on public.loans (book_id) where returned_on is null;
create index loans_reader on public.loans (reader_id);

-- Chi ha prenotato dal sito o al banco, se è già un lettore.
alter table public.reservations add column reader_id bigint references public.readers on delete set null;

/** Ricalcola la data di rientro di un libro dai suoi prestiti in corso. */
create function public.sync_due_back(p_book bigint) returns void
language sql security definer set search_path = '' as $$
  update public.books b set due_back = (
    select case when count(*) >= b.copies then min(l.due_on) end
    from public.loans l where l.book_id = b.id and l.returned_on is null
  ) where b.id = p_book;
$$;

create function public.loans_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform public.sync_due_back(old.book_id); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform public.sync_due_back(new.book_id); end if;
  return null;
end;
$$;

create trigger loans_sync after insert or update or delete on public.loans
  for each row execute function public.loans_changed();

-- Anche il numero di copie cambia la disponibilità.
create function public.copies_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.sync_due_back(new.id);
  return null;
end;
$$;

create trigger books_copies_sync after update of copies on public.books
  for each row when (old.copies is distinct from new.copies) execute function public.copies_changed();

revoke execute on function public.sync_due_back(bigint), public.loans_changed(), public.copies_changed()
  from public, anon, authenticated;

/** Presta una copia a un lettore. Rifiuta se tutte le copie sono già fuori. */
create function public.lend(p_book bigint, p_reader bigint, p_days int default 30) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  v_copies int;
  v_out int;
  v_loan bigint;
begin
  if p_days not between 1 and 120 then raise exception 'bad_days'; end if;
  select copies into v_copies from public.books where id = p_book for update;
  if not found then raise exception 'no_book'; end if;
  select count(*) into v_out from public.loans where book_id = p_book and returned_on is null;
  if v_out >= v_copies then raise exception 'no_copies'; end if;
  insert into public.loans (book_id, reader_id, due_on)
    values (p_book, p_reader, public.library_today() + p_days)
    returning id into v_loan;
  return v_loan;
end;
$$;

/** Il libro è rientrato. */
create function public.return_loan(p_loan bigint) returns boolean
language sql security invoker set search_path = '' as $$
  with changed as (
    update public.loans set returned_on = public.library_today()
    where id = p_loan and returned_on is null returning id
  )
  select exists (select 1 from changed);
$$;

/** Rinnova di altri giorni, al massimo due volte, e mai se qualcuno aspetta il libro. */
create function public.renew_loan(p_loan bigint, p_days int default 30) returns date
language plpgsql security invoker set search_path = '' as $$
declare
  v_loan public.loans;
  v_due date;
begin
  select * into v_loan from public.loans where id = p_loan and returned_on is null for update;
  if not found then raise exception 'no_loan'; end if;
  if v_loan.renewals >= 2 then raise exception 'too_many_renewals'; end if;
  if exists (select 1 from public.reservations where book_id = v_loan.book_id) then raise exception 'reserved'; end if;
  update public.loans
    set due_on = greatest(due_on, public.library_today()) + p_days, renewals = renewals + 1
    where id = p_loan returning due_on into v_due;
  return v_due;
end;
$$;

/**
 * Il lettore ritira il libro prenotato: diventa (o resta) un lettore registrato, parte il prestito e la
 * prenotazione si chiude. Il lettore si riconosce dal telefono.
 */
create or replace function public.hand_over(p_book_id bigint) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_reservation public.reservations;
  v_reader bigint;
begin
  select * into v_reservation from public.reservations where book_id = p_book_id;
  if not found then return false; end if;
  v_reader := v_reservation.reader_id;
  if v_reader is null then
    select id into v_reader from public.readers
      where regexp_replace(coalesce(phone, ''), '\D', '', 'g') = regexp_replace(v_reservation.phone, '\D', '', 'g')
      limit 1;
  end if;
  if v_reader is null then
    insert into public.readers (name, phone) values (v_reservation.name, v_reservation.phone)
      returning id into v_reader;
  end if;
  perform public.lend(p_book_id, v_reader);
  delete from public.reservations where id = v_reservation.id;
  return true;
end;
$$;

alter table public.readers enable row level security;
alter table public.loans enable row level security;
revoke all on public.readers, public.loans from anon, authenticated;
grant select, insert, update, delete on public.readers to authenticated;
grant select, insert, update on public.loans to authenticated;
grant update (reader_id) on public.reservations to authenticated;

create policy "il personale gestisce i lettori" on public.readers
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "il personale vede i prestiti" on public.loans
  for select to authenticated using ((select public.is_staff()));
create policy "il personale scrive i prestiti" on public.loans
  for insert to authenticated with check ((select public.is_staff()));
create policy "il personale aggiorna i prestiti" on public.loans
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "il personale collega le prenotazioni" on public.reservations
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

revoke execute on function public.lend(bigint, bigint, int), public.return_loan(bigint), public.renew_loan(bigint, int)
  from public, anon;
grant execute on function public.lend(bigint, bigint, int), public.return_loan(bigint), public.renew_loan(bigint, int)
  to authenticated;

alter publication supabase_realtime add table public.readers, public.loans;
