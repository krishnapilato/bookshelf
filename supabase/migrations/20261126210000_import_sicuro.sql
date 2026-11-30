-- Un import non perde mai niente e si può sempre annullare.
--   · Le colonne che non corrispondono a un campo restano con il libro, in `original` ("dati originali").
--   · Ogni import ha il suo registro: quali libri ha creato e quante copie ha aggiunto a libri già presenti.
--   · "Annulla import" toglie esattamente quello, e niente altro.

alter table public.books add column original jsonb not null default '{}'
  check (jsonb_typeof(original) = 'object' and pg_column_size(original) < 16000);

create table public.imports (
  id         bigint generated always as identity primary key,
  file_name  text not null check (char_length(file_name) between 1 and 200),
  created_by uuid not null default auth.uid() references public.staff on delete cascade,
  created_at timestamptz not null default now(),
  undone_at  timestamptz
);

create table public.import_items (
  import_id  bigint not null references public.imports on delete cascade,
  book_id    bigint not null references public.books on delete cascade,
  added_copy boolean not null,
  copies     int not null check (copies between 1 and 99)
);

create index import_items_import on public.import_items (import_id);

alter table public.imports enable row level security;
alter table public.import_items enable row level security;
revoke all on public.imports, public.import_items from anon, authenticated;
grant select, insert on public.imports to authenticated;
grant select on public.import_items to authenticated;

create policy "il personale vede gli import" on public.imports
  for select to authenticated using ((select public.is_staff()));
create policy "il personale avvia un import" on public.imports
  for insert to authenticated with check ((select public.is_staff()));
create policy "il personale vede cosa ha importato" on public.import_items
  for select to authenticated using ((select public.is_staff()));

/** Annulla un import: via i libri che ha creato, via le copie che ha aggiunto agli altri. */
create function public.undo_import(p_import bigint) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_count int;
begin
  if not public.is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  update public.imports set undone_at = now() where id = p_import and undone_at is null;
  if not found then return 0; end if;
  update public.books b set copies = greatest(b.copies - i.copies, 1)
    from public.import_items i
    where i.import_id = p_import and i.added_copy and i.book_id = b.id;
  delete from public.books b using public.import_items i
    where i.import_id = p_import and not i.added_copy and i.book_id = b.id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.undo_import(bigint) from public, anon;
grant execute on function public.undo_import(bigint) to authenticated;

-- La registrazione ricorda i dati originali e, se arriva da un import, lo annota nel suo registro.
drop function public.proxy_register(text, text, text[], text, int, int, text[], public.book_status, int, text[]);

create function public.proxy_register(
  p_isbn text, p_title text, p_authors text[], p_publisher text, p_year int, p_pages int,
  p_subjects text[], p_status public.book_status, p_copies int default 1, p_genres text[] default null,
  p_original jsonb default '{}', p_import bigint default null
) returns table (book_id bigint, added_copy boolean)
language plpgsql security invoker set search_path = '' as $$
begin
  if p_copies is null or p_copies < 1 or p_copies > 99 then raise exception 'bad_copies'; end if;
  added_copy := false;
  if p_isbn is not null then
    update public.books set copies = least(copies + p_copies, 99) where isbn = p_isbn
      returning id into book_id;
    added_copy := found;
  end if;
  if not added_copy then
    insert into public.books (isbn, title, authors, publisher, year, pages, subjects, genres, copies, status, original)
      values (p_isbn, p_title, coalesce(p_authors, '{}'), p_publisher, p_year, p_pages,
              coalesce(p_subjects, '{}'),
              coalesce(nullif(p_genres, '{}'), public.genres_from_subjects(coalesce(p_subjects, '{}'))),
              p_copies, p_status, coalesce(p_original, '{}'))
      returning id into book_id;
  end if;
  if p_import is not null then
    insert into public.import_items (import_id, book_id, added_copy, copies)
      values (p_import, book_id, added_copy, p_copies);
  end if;
  return next;
end;
$$;

revoke execute on function public.proxy_register(text, text, text[], text, int, int, text[], public.book_status, int, text[], jsonb, bigint)
  from public, anon, authenticated;
grant execute on function public.proxy_register(text, text, text[], text, int, int, text[], public.book_status, int, text[], jsonb, bigint)
  to service_role;
