-- Import del catalogo da file. Le intestazioni conosciute non stanno nel codice: sono dati, e crescono da sole.
-- Ogni volta che il personale conferma un abbinamento ("Anno ed." è l'anno), quel nome viene ricordato, così il
-- file successivo dello stesso programma si abbina senza domande. Il riconoscimento principale resta il
-- contenuto delle colonne (ISBN, anni, nomi): le intestazioni servono a confermarlo.

create table public.import_aliases (
  alias      text primary key check (char_length(alias) between 1 and 60),
  field      text not null check (field in ('isbn', 'title', 'authors', 'publisher', 'year', 'genres', 'copies')),
  confirmed  int not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.import_aliases enable row level security;
revoke all on public.import_aliases from anon, authenticated;
grant select on public.import_aliases to authenticated;

create policy "il personale legge le intestazioni note" on public.import_aliases
  for select to authenticated using ((select public.is_staff()));

/** Ricorda gli abbinamenti confermati: un'intestazione già vista passa al campo scelto per ultimo. */
create function public.remember_import_aliases(p_aliases jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  insert into public.import_aliases (alias, field)
    select lower(trim(key)), value
    from jsonb_each_text(p_aliases)
    where char_length(trim(key)) between 1 and 60
      and value in ('isbn', 'title', 'authors', 'publisher', 'year', 'genres', 'copies')
  on conflict (alias) do update
    set field = excluded.field,
        confirmed = public.import_aliases.confirmed + 1,
        updated_at = now();
end;
$$;

revoke execute on function public.remember_import_aliases(jsonb) from public, anon;
grant execute on function public.remember_import_aliases(jsonb) to authenticated;

-- Un punto di partenza, non un elenco chiuso: le intestazioni più comuni in italiano e in inglese.
insert into public.import_aliases (alias, field, confirmed) values
  ('isbn', 'isbn', 0), ('ean', 'isbn', 0), ('codice isbn', 'isbn', 0),
  ('titolo', 'title', 0), ('title', 'title', 0),
  ('autore', 'authors', 0), ('autori', 'authors', 0), ('author', 'authors', 0), ('authors', 'authors', 0),
  ('editore', 'publisher', 0), ('casa editrice', 'publisher', 0), ('publisher', 'publisher', 0),
  ('anno', 'year', 0), ('year', 'year', 0), ('anno di pubblicazione', 'year', 0),
  ('genere', 'genres', 0), ('genre', 'genres', 0), ('categoria', 'genres', 0),
  ('copie', 'copies', 0), ('copies', 'copies', 0), ('esemplari', 'copies', 0);

-- La registrazione accetta anche quante copie e quali generi: un catalogo importato li sa già.
drop function public.proxy_register(text, text, text[], text, int, int, text[], public.book_status);

create function public.proxy_register(
  p_isbn text, p_title text, p_authors text[], p_publisher text, p_year int, p_pages int,
  p_subjects text[], p_status public.book_status, p_copies int default 1, p_genres text[] default null
) returns table (book_id bigint, added_copy boolean)
language plpgsql security invoker set search_path = '' as $$
begin
  if p_copies is null or p_copies < 1 or p_copies > 99 then raise exception 'bad_copies'; end if;
  if p_isbn is not null then
    update public.books set copies = least(copies + p_copies, 99) where isbn = p_isbn
      returning id into book_id;
    if found then
      added_copy := true;
      return next;
      return;
    end if;
  end if;
  insert into public.books (isbn, title, authors, publisher, year, pages, subjects, genres, copies, status)
    values (p_isbn, p_title, coalesce(p_authors, '{}'), p_publisher, p_year, p_pages,
            coalesce(p_subjects, '{}'),
            coalesce(nullif(p_genres, '{}'), public.genres_from_subjects(coalesce(p_subjects, '{}'))),
            p_copies, p_status)
    returning id into book_id;
  added_copy := false;
  return next;
end;
$$;

revoke execute on function public.proxy_register(text, text, text[], text, int, int, text[], public.book_status, int, text[])
  from public, anon, authenticated;
grant execute on function public.proxy_register(text, text, text[], text, int, int, text[], public.book_status, int, text[])
  to service_role;
