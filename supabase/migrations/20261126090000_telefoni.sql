-- Telefoni associati e cache delle ricerche.
--
-- Un telefono non ha chiavi né password: il personale genera dal gestionale un codice monouso (un QR, valido
-- 10 minuti), il telefono lo inquadra e lo consegna al proxy, che in cambio gli dà un gettone tutto suo.
-- Nel database restano solo le impronte SHA-256 di codici e gettoni: chi legge il database non può usarli.

create extension if not exists pgcrypto with schema extensions;

create table public.devices (
  id           bigint generated always as identity primary key,
  name         text not null check (char_length(name) between 1 and 40),
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at   timestamptz
);

create table public.pairing_codes (
  code_hash  text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  name       text not null check (char_length(name) between 1 and 40),
  created_by uuid not null default auth.uid() references public.staff on delete cascade,
  expires_at timestamptz not null default now() + interval '10 minutes',
  used_at    timestamptz
);

-- Ciò che le fonti hanno detto di un ISBN, già ripulito: lo legge e lo scrive solo il proxy.
create table public.lookup_cache (
  isbn       text primary key check (isbn ~ '^\d{13}$'),
  candidates jsonb not null,
  fetched_at timestamptz not null default now()
);

alter table public.devices enable row level security;
alter table public.pairing_codes enable row level security;
alter table public.lookup_cache enable row level security;

revoke all on public.devices, public.pairing_codes, public.lookup_cache from anon, authenticated;
grant select (id, name, created_at, last_seen_at, revoked_at) on public.devices to authenticated;
grant update (revoked_at) on public.devices to authenticated;

create policy "il personale vede i telefoni" on public.devices
  for select to authenticated using ((select public.is_staff()));
create policy "il personale revoca i telefoni" on public.devices
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

/**
 * Un codice per associare un telefono, da mostrare come QR. Restituisce il codice in chiaro una volta sola;
 * i codici scaduti e non usati si cancellano qui, alla prossima associazione.
 */
create function public.create_pairing_code(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not public.is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  delete from public.pairing_codes where expires_at < now();
  insert into public.pairing_codes (code_hash, name)
    values (encode(extensions.digest(v_code, 'sha256'), 'hex'), trim(p_name));
  return v_code;
end;
$$;

revoke execute on function public.create_pairing_code(text) from public, anon;
grant execute on function public.create_pairing_code(text) to authenticated;

-- Il gestionale vede comparire il telefono appena associato.
alter publication supabase_realtime add table public.devices;
