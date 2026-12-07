-- Al Novelle: daily maintenance job (P6). Requirements: D-01, A-08.
-- Called once a day by /api/cron/daily. The call itself is the query that keeps a Free-plan
-- project from being paused; it also clears rate-limit windows older than 7 days.
-- Returns how many rows were deleted.
create or replace function public.daily_maintenance()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  delete from private.rate_limits where window_start < now() - interval '7 days';
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

revoke all on function public.daily_maintenance() from public, anon, authenticated;
grant execute on function public.daily_maintenance() to service_role;
