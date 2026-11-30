-- Gestionale e sito pubblicati leggono ormai solo `genres`: la vecchia colonna con un genere solo se ne va.
alter table public.books drop column genre;

revoke update on public.books from authenticated;
grant update (title, authors, publisher, year, genres, recommended, due_back, copies, status)
  on public.books to authenticated;
