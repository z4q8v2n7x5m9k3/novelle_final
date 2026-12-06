-- P4: let trusted maintenance keep an explicit courses.updated_at (C-11, S-04; DECISIONS #79).
--
-- courses_set_updated_at() (migration 0900) never trusts a supplied updated_at, so restoring a
-- course to an exact earlier state (the e2e slot swap, a data repair, a restore from backup) was
-- impossible: any status change re-stamped updated_at, which also feeds the sitemap lastmod.
--
-- Now, when the statement runs as service_role (server scripts) or postgres (SQL editor,
-- migrations) AND sets updated_at to a different value on purpose, that value is kept. Staff
-- sessions (authenticated) are unchanged: their updated_at is always the server clock, so the
-- 409 conflict check stays trustworthy. service_role already bypasses RLS and can write any
-- column, so this adds no new capability for it.

create or replace function public.courses_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.updated_at is distinct from old.updated_at then
    if current_user in ('service_role', 'postgres') then
      -- Trusted maintenance restoring an exact timestamp: keep it.
      return new;
    end if;
    -- The statement touched updated_at on purpose (save_course does, so child-only edits count).
    -- The value itself is never trusted from a staff session.
    new.updated_at := clock_timestamp();
  elsif (to_jsonb(new) - 'sort_order' - 'updated_at' - 'updated_by')
     = (to_jsonb(old) - 'sort_order' - 'updated_at' - 'updated_by') then
    new.updated_at := old.updated_at;
    new.updated_by := old.updated_by;
  else
    new.updated_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.courses_set_updated_at() from public, anon, authenticated;
