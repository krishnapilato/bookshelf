-- Le scritture del proxy Go, in un solo passo ciascuna. Le chiama solo il proxy (chiave segreta, ruolo
-- service_role): né il sito né l'app né il gestionale possono usarle.

/**
 * Registra un libro letto dal telefono. Se l'ISBN è già a catalogo aggiunge una copia invece di un doppione.
 * Restituisce l'id del libro e se è stata aggiunta una copia (serve ad "Annulla").
 */
create function public.proxy_register(
  p_isbn text, p_title text, p_authors text[], p_publisher text, p_year int, p_pages int,
  p_subjects text[], p_status public.book_status
) returns table (book_id bigint, added_copy boolean)
language plpgsql security invoker set search_path = '' as $$
begin
  if p_isbn is not null then
    update public.books set copies = copies + 1 where isbn = p_isbn
      returning id into book_id;
    if found then
      added_copy := true;
      return next;
      return;
    end if;
  end if;
  insert into public.books (isbn, title, authors, publisher, year, pages, subjects, status)
    values (p_isbn, p_title, coalesce(p_authors, '{}'), p_publisher, p_year, p_pages,
            coalesce(p_subjects, '{}'), p_status)
    returning id into book_id;
  added_copy := false;
  return next;
end;
$$;

/** "Annulla" subito dopo la registrazione: toglie la copia aggiunta, o il libro appena creato. */
create function public.proxy_undo(p_book_id bigint, p_added_copy boolean) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if p_added_copy then
    update public.books set copies = copies - 1 where id = p_book_id and copies > 1;
  else
    delete from public.books where id = p_book_id;
  end if;
  return found;
end;
$$;

/** Una copia in più di un libro già a catalogo, scelto dalla lista dell'app. */
create function public.proxy_add_copy(p_book_id bigint) returns boolean
language sql security invoker set search_path = '' as $$
  with changed as (
    update public.books set copies = copies + 1 where id = p_book_id and copies < 99 returning id
  )
  select exists (select 1 from changed);
$$;

revoke execute on function public.proxy_register(text, text, text[], text, int, int, text[], public.book_status)
  from public, anon, authenticated;
revoke execute on function public.proxy_undo(bigint, boolean) from public, anon, authenticated;
revoke execute on function public.proxy_add_copy(bigint) from public, anon, authenticated;
grant execute on function public.proxy_register(text, text, text[], text, int, int, text[], public.book_status)
  to service_role;
grant execute on function public.proxy_undo(bigint, boolean) to service_role;
grant execute on function public.proxy_add_copy(bigint) to service_role;
