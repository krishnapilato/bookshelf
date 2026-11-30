-- Il telefono chiede, insieme al catalogo, se è ancora associato: così una revoca nel gestionale lo riporta
-- alla schermata del QR in pochi secondi, senza aspettare la prossima scrittura. Risponde solo sì o no, e solo
-- a chi ha il gettone (256 bit: non si indovina). Nel database c'è solo la sua impronta SHA-256.
create function public.device_active(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.devices
    where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and revoked_at is null
  );
$$;

revoke execute on function public.device_active(text) from public;
grant execute on function public.device_active(text) to anon;
