-- Quante richieste accetta il proxy in una settimana e in un mese, contate qui: la memoria della funzione si svuota
-- quando si spegne.
--
-- Da applicare PRIMA di pubblicare il proxy che la usa. Quello già online non se ne accorge.

create table public.proxy_usage (
  day      date primary key,
  requests int not null
);
alter table public.proxy_usage enable row level security;
revoke all on public.proxy_usage from anon, authenticated;
grant select, insert, update on public.proxy_usage to service_role;

/**
 * Conta una richiesta e dice se si può servire: 5.000 in sette giorni e 15.000 in trenta, meno dell'1% dei due milioni
 * che Cloud Run regala ogni mese. Tre persone che registrano cento libri al giorno ne fanno circa 3.000 a settimana.
 */
create function public.proxy_allow() returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_week  bigint;
  v_month bigint;
begin
  select sum(requests) filter (where day > v_today - 7), sum(requests) into v_week, v_month
    from public.proxy_usage where day > v_today - 30;
  if v_week >= 5000 or v_month >= 15000 then return false; end if;
  insert into public.proxy_usage as u (day, requests) values (v_today, 1)
    on conflict (day) do update set requests = u.requests + 1;
  return true;
end;
$$;

/** Il telefono con questo gettone, se non è revocato: ne segna l'uso e conta la richiesta, in un viaggio solo. */
create function public.proxy_device(p_token_hash text) returns table (id bigint, allowed boolean)
language plpgsql security invoker set search_path = '' as $$
begin
  update public.devices d set last_seen_at = now()
    where d.token_hash = p_token_hash and d.revoked_at is null returning d.id into id;
  if not found then return; end if;
  allowed := public.proxy_allow();
  return next;
end;
$$;

revoke execute on function public.proxy_allow() from public, anon, authenticated;
revoke execute on function public.proxy_device(text) from public, anon, authenticated;
grant execute on function public.proxy_allow() to service_role;
grant execute on function public.proxy_device(text) to service_role;
