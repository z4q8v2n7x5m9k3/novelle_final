-- Al Novelle: fixed-window rate limiter (P2). Requirements: A-06.
-- Used by login (5 / 15 min per IP and per email), forgot-password (3 / hour per IP and per
-- email) and, in P5, the enquiry form. Keys are built and hashed by the app
-- (src/lib/auth/rate-limit.ts), so no raw email or IP address is stored here.
--
-- The table lives in the non-exposed `private` schema. The two functions are SECURITY DEFINER
-- in `public` (so the server can call them through the typed RPC) and executable by
-- service_role only.

create table if not exists private.rate_limits (
  key          text primary key check (char_length(key) between 1 and 200),
  window_start timestamptz not null default now(),
  hits         integer not null default 0 check (hits >= 0)
);
create index if not exists rate_limits_window_start_idx on private.rate_limits (window_start);
alter table private.rate_limits enable row level security;
alter table private.rate_limits force row level security;
revoke all on private.rate_limits from public, anon, authenticated;

-- Records one hit for `key` and returns true when the hit is allowed (hits in the current
-- window <= max_hits). A window older than window_seconds restarts at 1. Blocked attempts
-- still count, so hammering a locked key does not shorten the lock.
create or replace function public.hit_rate_limit(key text, window_seconds integer, max_hits integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  current_hits integer;
begin
  if key is null or window_seconds is null or window_seconds <= 0 or max_hits is null or max_hits <= 0 then
    raise exception 'hit_rate_limit: invalid arguments' using errcode = '22023';
  end if;

  insert into private.rate_limits as r (key, window_start, hits)
  values (hit_rate_limit.key, now(), 1)
  on conflict on constraint rate_limits_pkey do update
    set hits = case
                 when r.window_start <= now() - make_interval(secs => hit_rate_limit.window_seconds) then 1
                 else r.hits + 1
               end,
        window_start = case
                 when r.window_start <= now() - make_interval(secs => hit_rate_limit.window_seconds) then now()
                 else r.window_start
               end
  returning r.hits into current_hits;

  -- Opportunistic cleanup: about 1 call in 50 purges windows older than a day.
  if random() < 0.02 then
    delete from private.rate_limits where window_start < now() - interval '1 day';
  end if;

  return current_hits <= max_hits;
end;
$$;

-- Seconds until `key`'s current window ends (0 when there is no active window).
-- Lets the UI say "try again in X minutes".
create or replace function public.rate_limit_retry_after(key text, window_seconds integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select greatest(0, ceil(extract(epoch from (r.window_start + make_interval(secs => rate_limit_retry_after.window_seconds) - now()))))::integer
       from private.rate_limits r
      where r.key = rate_limit_retry_after.key),
    0);
$$;

revoke all on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.rate_limit_retry_after(text, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;
grant execute on function public.rate_limit_retry_after(text, integer) to service_role;
