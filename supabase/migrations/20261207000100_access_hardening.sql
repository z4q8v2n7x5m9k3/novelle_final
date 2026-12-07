-- QA fixes 1 and 6: no default staff role, and two-step verification enforced by the database.
-- Requirements: A-01, A-05, A-07, A-10 (DECISIONS #100, #101).

-- ---------------------------------------------------------------------------
-- 1. New auth users get NO role unless the service role put one in app_metadata.
-- ---------------------------------------------------------------------------
-- profiles.role = null means "no staff access": private.is_staff()/is_admin() already coalesce a
-- null role to false, and requireRole() treats it as FORBIDDEN.
alter table public.profiles alter column role drop default;
alter table public.profiles alter column role drop not null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested text := new.raw_app_meta_data ->> 'role';
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    case when requested in ('admin', 'content_editor') then requested end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- The last-admin guard compared with <>, which is null (so it did nothing) for a null role.
create or replace function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'admin'
     and (tg_op = 'DELETE' or new.role is distinct from 'admin') then
    perform pg_advisory_xact_lock(hashtext('public.profiles.last_admin'));
    if not exists (select 1 from public.profiles where role = 'admin' and id <> old.id) then
      raise exception 'LAST_ADMIN: cannot remove or demote the last admin'
        using errcode = 'P0001';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- A role-less account cannot read or rename even its own profile row.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using ((id = (select auth.uid()) and (select private.is_staff())) or (select private.is_admin()));
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using ((id = (select auth.uid()) and (select private.is_staff())) or (select private.is_admin()))
  with check ((id = (select auth.uid()) and (select private.is_staff())) or (select private.is_admin()));

-- ---------------------------------------------------------------------------
-- 2. MFA: a user with a verified factor needs an aal2 session for every staff read and write.
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER because auth.mfa_factors is not readable by `authenticated`.
create or replace function private.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
         where f.user_id = (select auth.uid()) and f.status = 'verified');
$$;
revoke all on function private.mfa_satisfied() from public, anon;
grant execute on function private.mfa_satisfied() to authenticated, service_role;

-- RESTRICTIVE policies are ANDed with the existing permissive ones, so they can only take access
-- away. Rows the public can already read stay readable.
do $$
declare
  t text;
  public_row text;
begin
  foreach t in array array[
    'posts', 'post_categories', 'post_tags', 'authors', 'categories', 'tags', 'trainers', 'courses',
    'course_modules', 'course_faqs', 'course_batches', 'course_trainers', 'media_assets',
    'slug_history', 'site_settings', 'profiles'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_mfa_insert', t);
    execute format('create policy %I on public.%I as restrictive for insert to authenticated with check ((select private.mfa_satisfied()))', t || '_mfa_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_mfa_update', t);
    execute format('create policy %I on public.%I as restrictive for update to authenticated using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()))', t || '_mfa_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_mfa_delete', t);
    execute format('create policy %I on public.%I as restrictive for delete to authenticated using ((select private.mfa_satisfied()))', t || '_mfa_delete', t);

    public_row := case
      when t = 'posts' then '(status = ''published'' and published_at <= now())'
      when t = 'courses' then 'status = ''published'''
      when t in ('post_categories', 'post_tags') then 'private.post_is_live(post_id)'
      when t in ('course_modules', 'course_faqs', 'course_batches', 'course_trainers') then 'private.course_is_live(course_id)'
      when t in ('media_assets', 'slug_history') then 'false'
      when t = 'profiles' then 'id = (select auth.uid())' -- sign-in reads its own role before the MFA step
    end; -- null: every row of the table is public
    if public_row is not null then
      execute format('drop policy if exists %I on public.%I', t || '_mfa_select', t);
      execute format('create policy %I on public.%I as restrictive for select to authenticated using ((select private.mfa_satisfied()) or %s)', t || '_mfa_select', t, public_row);
    end if;
  end loop;
end$$;

-- storage.objects needs no policy: no client role may write to it (20261206000300).
