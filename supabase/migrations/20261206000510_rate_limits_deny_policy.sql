-- Al Novelle: explicit deny policy on private.rate_limits (P2). Requirements: A-06.
-- 0500 already denied client roles (no grants, RLS forced, no policies). The Supabase advisor
-- flags "RLS enabled, no policy" (lint 0008), so the intent is spelled out: client roles get a
-- restrictive policy that matches nothing. Only the SECURITY DEFINER functions touch the table.
drop policy if exists rate_limits_no_client_access on private.rate_limits;
create policy rate_limits_no_client_access on private.rate_limits
  as restrictive for all to anon, authenticated
  using (false) with check (false);
