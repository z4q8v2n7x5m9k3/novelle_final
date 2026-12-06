-- Al Novelle: staff can edit their own display name (P2). Requirements: A-01, A-08.
-- Before: only admins could update profiles. /admin/account lets every user change their name,
-- so the single UPDATE policy now also matches the user's own row, and a guard trigger limits
-- non-admins to `full_name` (role, email and id stay admin/service-role only).

alter table public.profiles drop constraint if exists profiles_full_name_length;
alter table public.profiles add constraint profiles_full_name_length
  check (full_name is null or char_length(full_name) <= 120);

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

create or replace function private.guard_profile_self_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Service role / migrations have no auth.uid(); admins may change anything (last-admin guard
  -- still applies). Everyone else may only change full_name on their own row.
  if (select auth.uid()) is not null and not private.is_admin() then
    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.role is distinct from old.role
       or new.created_at is distinct from old.created_at then
      raise exception 'PROFILE_FIELDS: only full_name can be changed' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_profile_self_update() from public, anon, authenticated;

drop trigger if exists profiles_guard_self_update on public.profiles;
create trigger profiles_guard_self_update
  before update on public.profiles
  for each row execute function private.guard_profile_self_update();
