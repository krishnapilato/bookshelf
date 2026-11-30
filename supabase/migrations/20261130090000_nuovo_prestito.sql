-- Il libro si dà direttamente: niente più prenotazioni.
--
-- Da applicare PRIMA di pubblicare il gestionale che la usa. Aggiunge solo una funzione: non tocca i dati né le
-- funzioni di prima, quindi il gestionale già online continua a funzionare. La tabella `reservations` e le sue
-- funzioni si tolgono dopo la pubblicazione, con una migrazione a parte.

/**
 * Dà una copia libera a una persona per trenta giorni. Chi la prende si riconosce da nome e telefono insieme: in
 * famiglia il numero è spesso lo stesso, e il prestito deve restare a chi l'ha preso.
 * Risponde 'ok', 'taken' (tutte le copie sono in prestito) o 'missing' (il libro non è, o non è più, a catalogo).
 */
create function public.lend_book(p_book bigint, p_name text, p_phone text) returns text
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
  insert into public.loans (book_id, reader_id, due_on) values (p_book, v_reader, public.library_today() + 30);
  return 'ok';
end;
$$;

revoke execute on function public.lend_book(bigint, text, text) from public, anon;
grant execute on function public.lend_book(bigint, text, text) to authenticated;
