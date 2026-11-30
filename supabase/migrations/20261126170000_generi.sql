-- Fino a due generi per libro, in italiano. Le fonti danno "soggetti" in tante lingue e forme ("Fiction",
-- "Juvenile fiction", "Poesía chilena"…): una sola regola, qui nel database, li trasforma in generi da
-- scaffale. Il personale può sempre cambiarli dal gestionale, scegliendo da un elenco che cresce con il catalogo.

alter table public.books add column genres text[] not null default '{}'
  check (cardinality(genres) <= 2 and array_to_string(genres, '') !~ '[[:cntrl:]]');

/**
 * I due generi più specifici trovati nei soggetti, in ordine di priorità: prima quelli precisi (Gialli,
 * Fantasy, Poesia…), "Narrativa" solo se non c'è altro. Nessun soggetto riconosciuto: nessun genere.
 */
create function public.genres_from_subjects(p_subjects text[]) returns text[]
language sql immutable set search_path = '' as $$
  with rules (pattern, genre, priority) as (
    values
      ('fantascienza|science fiction', 'Fantascienza', 1),
      ('fantasy', 'Fantasy', 1),
      ('thriller|mystery|crime|detective|giallo|noir', 'Gialli', 1),
      ('poetry|poesia|poesía|poems', 'Poesia', 1),
      ('juvenile|young adult|children|ragazzi|bambini', 'Ragazzi', 1),
      ('biography|autobiography|biografia|memoir', 'Biografie', 1),
      ('cooking|cookery|recipes|ricett|cucina|gastronom', 'Cucina', 1),
      ('philosophy|filosofia', 'Filosofia', 2),
      ('psycholog|psicolog|neuro', 'Psicologia', 2),
      ('religion|religione|theology|teologia', 'Religione', 2),
      ('travel|viaggi', 'Viaggi', 2),
      ('business|economic|economia|management', 'Economia', 2),
      ('astronom|physics|chemistry|mathemat|science(?! fiction)|scienz', 'Scienza', 2),
      ('nature|natural history|animals|dinosaur|natura|botan', 'Natura', 2),
      ('folklore|tradizion|customs', 'Tradizioni', 2),
      ('^history|storia| history$|history of', 'Storia', 2),
      ('fiction|novel|romanz|narrativa|literature|letteratura', 'Narrativa', 3)
  ),
  found as (
    select r.genre, min(r.priority * 1000 + s.ord) as rank
    from unnest(p_subjects) with ordinality as s(subject, ord)
    join rules r on lower(s.subject) ~ r.pattern
    group by r.genre
  )
  select coalesce(array(select genre from found order by rank limit 2), '{}');
$$;

-- I libri già a catalogo: il genere scelto a mano resta il primo, gli altri vengono dai soggetti.
update public.books set genres = case
  when genre is not null then array[genre]
  else public.genres_from_subjects(subjects)
end;

-- La vecchia colonna genre resta finché gestionale e sito pubblicati la usano: la toglie la migrazione dopo.
grant update (genres) on public.books to authenticated;

-- La registrazione dal telefono calcola i generi dai soggetti delle fonti.
create or replace function public.proxy_register(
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
  insert into public.books (isbn, title, authors, publisher, year, pages, subjects, genres, status)
    values (p_isbn, p_title, coalesce(p_authors, '{}'), p_publisher, p_year, p_pages,
            coalesce(p_subjects, '{}'), public.genres_from_subjects(coalesce(p_subjects, '{}')), p_status)
    returning id into book_id;
  added_copy := false;
  return next;
end;
$$;
