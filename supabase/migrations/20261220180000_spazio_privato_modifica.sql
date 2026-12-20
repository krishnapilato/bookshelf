-- Spazio dei privati: correggere un proprio libro. Va solo nel progetto bookshelf-privati.

-- Riscrive i dati che si possono scrivere a mano; copie e condivisioni restano. False se il libro non è suo.
create function public.personal_edit_book(p_profile uuid, p_book bigint, p_data jsonb) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update personal.books set
    isbn = nullif(p_data ->> 'isbn', ''),
    title = trim(p_data ->> 'title'),
    authors = array(select trim(a) from jsonb_array_elements_text(p_data -> 'authors') a where trim(a) <> ''),
    publisher = nullif(trim(p_data ->> 'publisher'), ''),
    year = (p_data ->> 'year')::int,
    pages = (p_data ->> 'pages')::int,
    -- Un'app che non conosce ancora il genere non lo manda: resta quello che c'è.
    genre = case when p_data ? 'genre' then nullif(trim(p_data ->> 'genre'), '') else genre end
    where id = p_book and owner = p_profile;
  return found;
end;
$$;

revoke execute on function public.personal_edit_book(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.personal_edit_book(uuid, bigint, jsonb) to service_role;
