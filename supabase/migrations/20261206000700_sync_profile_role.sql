-- Al Novelle: keep profiles.role in step with auth.users.raw_app_meta_data.role (P3 STEP 0).
-- Requirements: A-01, A-07.
--
-- Supabase Auth's admin createUser() inserts the auth.users row first and stores app_metadata
-- in a later UPDATE, so the AFTER INSERT trigger (handle_new_user) only ever saw the default
-- role (DECISIONS #45). This AFTER UPDATE trigger applies the role once app_metadata lands.
--   - Only raw_app_meta_data is read (service-role settable). raw_user_meta_data is never used.
--   - Only 'admin' / 'content_editor' are applied; anything else is ignored.
--   - The UPDATE goes through public.profiles, so profiles_protect_last_admin still applies:
--     demoting the last admin through app_metadata fails like any other demotion.

create or replace function private.sync_profile_role_from_app_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested text := new.raw_app_meta_data ->> 'role';
begin
  if requested is null or requested not in ('admin', 'content_editor') then
    return new;
  end if;
  if requested is not distinct from (old.raw_app_meta_data ->> 'role')
     and exists (select 1 from public.profiles p where p.id = new.id and p.role = requested) then
    return new;
  end if;

  update public.profiles
     set role = requested
   where id = new.id
     and role is distinct from requested;
  return new;
end;
$$;

revoke all on function private.sync_profile_role_from_app_metadata() from public, anon, authenticated;

drop trigger if exists on_auth_user_app_metadata_updated on auth.users;
create trigger on_auth_user_app_metadata_updated
  after update of raw_app_meta_data on auth.users
  for each row execute function private.sync_profile_role_from_app_metadata();
