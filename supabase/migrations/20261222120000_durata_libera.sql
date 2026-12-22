-- La durata del prestito la decide chi sta al banco: trenta giorni sono solo la proposta, e si rinnova quante
-- volte serve.
--
-- Da applicare PRIMA di pubblicare il gestionale che la usa. Non tocca i prestiti in corso, e chi chiama le
-- funzioni senza i giorni (il gestionale già online) ne ha trenta come prima.

-- Il parametro nuovo cambia la firma: la funzione va tolta e rifatta, altrimenti ne resterebbero due uguali.
drop function public.lend_book(bigint, text, text);

/**
 * Dà una copia libera a una persona per `p_days` giorni. Chi la prende si riconosce da nome e telefono insieme: in
 * famiglia il numero è spesso lo stesso, e il prestito deve restare a chi l'ha preso.
 * Risponde 'ok', 'taken' (tutte le copie sono in prestito) o 'missing' (il libro non è, o non è più, a catalogo).
 */
create function public.lend_book(p_book bigint, p_name text, p_phone text, p_days int default 30) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_copies int;
  v_reader bigint;
begin
  -- La riga del libro bloccata: due computer insieme non danno la stessa copia.
  select copies into v_copies from public.books where id = p_book and status <> 'completing' for update;
  if not found then return 'missing'; end if;
  if (select count(*) from public.loans where book_id = p_book and returned_on is null) >= v_copies then
    return 'taken';
  end if;
  select id into v_reader from public.readers
    where lower(name) = lower(trim(p_name))
      and regexp_replace(coalesce(phone, ''), '\D', '', 'g') = regexp_replace(p_phone, '\D', '', 'g')
    order by id limit 1;
  if v_reader is null then
    insert into public.readers (name, phone) values (trim(p_name), trim(p_phone)) returning id into v_reader;
  end if;
  insert into public.loans (book_id, reader_id, due_on) values (p_book, v_reader, public.library_today() + p_days);
  return 'ok';
end;
$$;

revoke execute on function public.lend_book(bigint, text, text, int) from public, anon;
grant execute on function public.lend_book(bigint, text, text, int) to authenticated;

alter table public.loans
  drop constraint loans_renewals_check,
  add constraint loans_renewals_check check (renewals >= 0);

/** Rinnova di altri giorni, da oggi se il prestito è già scaduto. Quante volte, lo decide il personale. */
create or replace function public.renew_loan(p_loan bigint, p_days int default 30) returns date
language plpgsql security invoker set search_path = '' as $$
declare
  v_due date;
begin
  update public.loans
    set due_on = greatest(due_on, public.library_today()) + p_days, renewals = renewals + 1
    where id = p_loan and returned_on is null returning due_on into v_due;
  if not found then raise exception 'no_loan'; end if;
  return v_due;
end;
$$;
