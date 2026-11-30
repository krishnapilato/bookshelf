-- Un solo genere per libro, sempre in italiano. Gli "argomenti" delle fonti arrivano in tante lingue e forme
-- ("Juvenile fiction", "Poesía chilena", "nyt:combined-print…"): servono una volta, per ricavare il genere, e poi
-- non si tengono. La colonna resta perché le app già installate la leggono: contiene il genere, e basta.

create function public.one_italian_genre() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.genres := coalesce(new.genres[1:1], '{}');
  new.subjects := new.genres;
  return new;
end;
$$;

revoke execute on function public.one_italian_genre() from public, anon, authenticated;

create trigger books_one_genre before insert or update of genres, subjects on public.books
  for each row execute function public.one_italian_genre();

-- I libri già a catalogo: resta il primo genere, che è quello scelto a mano o il più specifico.
update public.books set genres = genres;

alter table public.books drop constraint if exists books_genres_check;
alter table public.books add constraint books_genres_check
  check (cardinality(genres) <= 1 and array_to_string(genres, '') !~ '[[:cntrl:]]');
