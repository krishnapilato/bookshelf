-- I generi tra cui scegliere non sono più scritti nel gestionale: stanno qui, ognuno nella sua famiglia, e il
-- personale li aggiunge (con il "+"), li rinomina e li toglie dal menu del genere. I libri tengono il nome del
-- genere, come prima: rinominare o togliere un genere aggiorna anche loro.

create table public.genres (
  id         bigint generated always as identity primary key,
  name       text not null check (char_length(name) between 1 and 40 and name !~ '[[:cntrl:]]'),
  family     text not null check (char_length(family) between 1 and 60 and family !~ '[[:cntrl:]]'),
  created_at timestamptz not null default now()
);

-- "Gialli" e "gialli" sono lo stesso genere.
create unique index genres_name_key on public.genres (lower(name));

alter table public.genres enable row level security;

-- Tutti leggono l'elenco (il sito e l'app ci raggruppano i libri); solo il personale lo cambia.
create policy "generi pubblici" on public.genres
  for select to anon, authenticated using (true);
create policy "il personale aggiunge generi" on public.genres
  for insert to authenticated with check ((select public.is_staff()));
create policy "il personale rinomina i generi" on public.genres
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "il personale toglie i generi" on public.genres
  for delete to authenticated using ((select public.is_staff()));

revoke all on public.genres from anon, authenticated;
grant select on public.genres to anon, authenticated;
grant insert (name, family) on public.genres to authenticated;
grant update (name) on public.genres to authenticated;
grant delete on public.genres to authenticated;

/**
 * Cambia nome a un genere, e ai libri che lo hanno, insieme. 'exists': il nome nuovo è già di un altro genere;
 * 'missing': il genere non c'è (più). Gira con i permessi di chi chiama, quindi solo il personale ci riesce.
 */
create function public.rename_genre(p_old text, p_new text) returns text
language plpgsql security invoker set search_path = '' as $$
begin
  update public.genres set name = p_new where name = p_old;
  if not found then
    return 'missing';
  end if;
  update public.books set genres = array[p_new] where genres = array[p_old];
  return 'ok';
exception when unique_violation then
  return 'exists';
end;
$$;

/** Toglie un genere dall'elenco: i libri che lo avevano restano senza. Quanti, o -1 se il genere non c'era. */
create function public.delete_genre(p_name text) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  cleared integer;
begin
  delete from public.genres where name = p_name;
  if not found then
    return -1;
  end if;
  update public.books set genres = '{}' where genres = array[p_name];
  get diagnostics cleared = row_count;
  return cleared;
end;
$$;

revoke execute on function public.rename_genre(text, text), public.delete_genre(text) from public, anon;
grant execute on function public.rename_genre(text, text), public.delete_genre(text) to authenticated;

-- I generi di sempre, nell'ordine del menu (lo stesso di admin/src/lib/library/types.ts).
insert into public.genres (family, name) values
  ('Romanzi e racconti', 'Narrativa'),
  ('Romanzi e racconti', 'Classici'),
  ('Romanzi e racconti', 'Avventura'),
  ('Romanzi e racconti', 'Fantascienza'),
  ('Romanzi e racconti', 'Fantasy'),
  ('Romanzi e racconti', 'Gialli'),
  ('Romanzi e racconti', 'Horror'),
  ('Romanzi e racconti', 'Romanzi rosa'),
  ('Romanzi e racconti', 'Romanzi storici'),
  ('Ragazzi e fumetti', 'Ragazzi'),
  ('Ragazzi e fumetti', 'Fumetti'),
  ('Poesia e teatro', 'Poesia'),
  ('Poesia e teatro', 'Teatro'),
  ('Storia e società', 'Storia'),
  ('Storia e società', 'Biografie'),
  ('Storia e società', 'Attualità'),
  ('Storia e società', 'Politica'),
  ('Storia e società', 'Diritto'),
  ('Storia e società', 'Economia'),
  ('Storia e società', 'Tradizioni'),
  ('Scienza e pensiero', 'Scienza'),
  ('Scienza e pensiero', 'Natura'),
  ('Scienza e pensiero', 'Salute'),
  ('Scienza e pensiero', 'Psicologia'),
  ('Scienza e pensiero', 'Filosofia'),
  ('Scienza e pensiero', 'Religione'),
  ('Scienza e pensiero', 'Lingue'),
  ('Arte e tempo libero', 'Arte'),
  ('Arte e tempo libero', 'Musica'),
  ('Arte e tempo libero', 'Cucina'),
  ('Arte e tempo libero', 'Sport'),
  ('Arte e tempo libero', 'Viaggi');

-- Un genere aggiunto da un collega compare subito nel menu di tutti.
alter publication supabase_realtime add table public.genres;
