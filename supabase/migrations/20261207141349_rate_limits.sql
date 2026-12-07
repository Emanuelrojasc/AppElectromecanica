-- §4.16 · paso 68 · migración "rate_limits" ---------------------------------------------------
-- Ventanas fijas por clave (p. ej. "login:<ip>:<correo>"). Solo service_role llama hit_rate_limit, desde
-- src/lib/rate-limit.ts; authenticated y anon no leen ni escriben la tabla (RLS sin políticas).
create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;   -- sin políticas
revoke all on public.rate_limits from anon, authenticated;
create or replace function public.hit_rate_limit(p_key text, p_limit int, p_window_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into public.rate_limits (key, window_start, hits) values (p_key, v_start, 1)
  on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;
  return v_hits <= p_limit;          -- false = bloqueado
end $$;
revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;
