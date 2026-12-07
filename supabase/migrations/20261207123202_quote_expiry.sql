-- §4.12 · paso 57 · migración "quote_expiry": el cron diario vence las cotizaciones enviadas cuya vigencia
-- terminó antes de la fecha dada. Solo service_role puede ejecutarla.
create or replace function public.expire_quotes(p_today date) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_count int;
begin
  perform set_config('mmi.system_transition', 'on', true);
  update public.quotes q set status = 'expired'
  where q.status = 'sent' and q.valid_until < p_today;
  get diagnostics v_count = row_count;
  perform set_config('mmi.system_transition', 'off', true);
  return v_count;
end $$;
revoke execute on function public.expire_quotes(date) from public, anon, authenticated;
grant execute on function public.expire_quotes(date) to service_role;
