-- Al Novelle: security + performance hardening after the first cloud advisor run (P2).
-- Requirements: A-07, A-10, B-14.
--
-- Security advisor (lints 0028/0029): SECURITY DEFINER helpers in the exposed `public`
-- schema were callable through /rest/v1/rpc by anon and authenticated.
--   * Policy helpers move to schema `private`, which PostgREST does not expose. Roles keep
--     USAGE/EXECUTE there because policies evaluate them as the querying role.
--   * resolve_slug_redirect stays in `public` (typed RPC) but only service_role may execute it;
--     the public site calls it from server code with the service-role client.
-- Performance advisor:
--   * auth_rls_initplan: auth.uid() and the helpers are wrapped in (select ...) so they run once
--     per statement, not once per row.
--   * multiple_permissive_policies: `for all` write policies are split into insert/update/delete,
--     and the two site_settings UPDATE policies are merged into one.
-- The resulting access matrix is identical to 20261206000200_rls.sql (tests/db/rls.test.ts).

-- ---------------------------------------------------------------------------
-- 1. private schema + helpers
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;
alter default privileges in schema private revoke all on functions from public;

create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid());
$$;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_user_role() in ('admin', 'content_editor'), false);
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_user_role() = 'admin', false);
$$;

create or replace function private.post_is_live(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.posts
     where id = p_post_id and status = 'published' and published_at <= now());
$$;

create or replace function private.course_is_live(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.courses where id = p_course_id and status = 'published');
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Recreate every public policy against private.* helpers
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end$$;

-- posts
create policy posts_select on public.posts for select to anon, authenticated
  using ((status = 'published' and published_at <= now()) or (select private.is_staff()));
create policy posts_insert on public.posts for insert to authenticated
  with check ((select private.is_staff()));
create policy posts_update on public.posts for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy posts_delete on public.posts for delete to authenticated
  using ((select private.is_staff()));

-- courses
create policy courses_select on public.courses for select to anon, authenticated
  using (status = 'published' or (select private.is_staff()));
create policy courses_insert on public.courses for insert to authenticated
  with check ((select private.is_staff()));
create policy courses_update on public.courses for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy courses_delete on public.courses for delete to authenticated
  using ((select private.is_staff()));

-- Public-read taxonomy tables: select for everyone, writes for staff.
do $$
declare
  t text;
begin
  foreach t in array array['authors', 'categories', 'tags', 'trainers'] loop
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_staff()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_staff()))', t || '_delete', t);
  end loop;
end$$;

-- Post link tables: visible when the post is live (or to staff).
do $$
declare
  t text;
begin
  foreach t in array array['post_categories', 'post_tags'] loop
    execute format('create policy %I on public.%I for select to anon, authenticated using (private.post_is_live(post_id) or (select private.is_staff()))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_staff()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_staff()))', t || '_delete', t);
  end loop;
end$$;

-- Course children: visible when the course is published (or to staff).
do $$
declare
  t text;
begin
  foreach t in array array['course_modules', 'course_faqs', 'course_batches', 'course_trainers'] loop
    execute format('create policy %I on public.%I for select to anon, authenticated using (private.course_is_live(course_id) or (select private.is_staff()))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_staff()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_staff()))', t || '_delete', t);
  end loop;
end$$;

-- media_assets: staff only (single policy, no overlap).
create policy media_assets_staff on public.media_assets for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- slug_history: staff read; admin may correct rows; normal writes come from the trigger.
create policy slug_history_select on public.slug_history for select to authenticated
  using ((select private.is_staff()));
create policy slug_history_insert on public.slug_history for insert to authenticated
  with check ((select private.is_admin()));
create policy slug_history_update on public.slug_history for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy slug_history_delete on public.slug_history for delete to authenticated
  using ((select private.is_admin()));

-- site_settings: public read; editors update seo.* only; admins everything.
create policy site_settings_select on public.site_settings for select to anon, authenticated
  using (true);
create policy site_settings_insert on public.site_settings for insert to authenticated
  with check ((select private.is_admin()));
create policy site_settings_update on public.site_settings for update to authenticated
  using ((select private.is_admin())
         or ((select private.current_user_role()) = 'content_editor' and key like 'seo.%'))
  with check ((select private.is_admin())
         or ((select private.current_user_role()) = 'content_editor' and key like 'seo.%'));
create policy site_settings_delete on public.site_settings for delete to authenticated
  using ((select private.is_admin()));

-- profiles: own row (any staff) or all rows (admin); only admin writes.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy profiles_insert on public.profiles for insert to authenticated
  with check ((select private.is_admin()));
create policy profiles_update on public.profiles for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy profiles_delete on public.profiles for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- 3. Drop the old public helpers (no policy references them any more)
-- ---------------------------------------------------------------------------
drop function if exists public.is_staff();
drop function if exists public.is_admin();
drop function if exists public.current_user_role();
drop function if exists public.post_is_live(uuid);
drop function if exists public.course_is_live(uuid);

-- ---------------------------------------------------------------------------
-- 4. Redirect lookup: server-only (service_role)
-- ---------------------------------------------------------------------------
revoke all on function public.resolve_slug_redirect(text, text) from public, anon, authenticated;
grant execute on function public.resolve_slug_redirect(text, text) to service_role;
