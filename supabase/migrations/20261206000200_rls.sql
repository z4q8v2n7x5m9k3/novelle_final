-- Al Novelle: row-level security and grants (P1). Requirements: A-10, A-07, B-04, B-05, C-12.
-- Model:
--   anon            : read live content only, never writes.
--   content_editor  : CRUD on content, media, taxonomy; settings 'seo.%' only; own profile read.
--   admin           : everything, incl. profiles and all settings.
-- RLS is the second line of defence; server code also calls requireRole() (P2).

-- ---------------------------------------------------------------------------
-- 1. Start from zero: no implicit privileges for anon/authenticated.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;

-- Helpers used inside policies / public lookups.
grant execute on function public.current_user_role() to anon, authenticated, service_role;
grant execute on function public.is_staff() to anon, authenticated, service_role;
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.resolve_slug_redirect(text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Table privileges (RLS below narrows rows).
-- ---------------------------------------------------------------------------
-- Public read surface.
grant select on public.posts, public.post_categories, public.post_tags,
               public.authors, public.categories, public.tags, public.trainers,
               public.courses, public.course_modules, public.course_faqs,
               public.course_batches, public.course_trainers, public.site_settings
  to anon, authenticated;

-- Staff write surface (authenticated only; policies require is_staff()/is_admin()).
grant insert, update, delete on public.posts, public.post_categories, public.post_tags,
               public.authors, public.categories, public.tags, public.trainers,
               public.courses, public.course_modules, public.course_faqs,
               public.course_batches, public.course_trainers, public.media_assets
  to authenticated;
grant select on public.media_assets, public.slug_history, public.profiles to authenticated;
grant insert, update, delete on public.profiles, public.slug_history to authenticated;
grant insert, update, delete on public.site_settings to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Enable + force RLS on every table.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'authors', 'categories', 'tags', 'posts', 'post_categories', 'post_tags',
    'trainers', 'courses', 'course_trainers', 'course_modules', 'course_faqs',
    'course_batches', 'media_assets', 'slug_history', 'site_settings'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end$$;

-- Drop policies we (re)create so the migration is re-runnable.
do $$
declare
  r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end$$;

-- ---------------------------------------------------------------------------
-- 4. Visibility predicates
-- ---------------------------------------------------------------------------
create or replace function public.post_is_live(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.posts
     where id = p_post_id and status = 'published' and published_at <= now());
$$;

create or replace function public.course_is_live(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.courses where id = p_course_id and status = 'published');
$$;

grant execute on function public.post_is_live(uuid) to anon, authenticated, service_role;
grant execute on function public.course_is_live(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Policies
-- ---------------------------------------------------------------------------
-- posts
create policy posts_select on public.posts for select to anon, authenticated
  using ((status = 'published' and published_at <= now()) or public.is_staff());
create policy posts_insert on public.posts for insert to authenticated
  with check (public.is_staff());
create policy posts_update on public.posts for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy posts_delete on public.posts for delete to authenticated
  using (public.is_staff());

-- post_categories / post_tags
create policy post_categories_select on public.post_categories for select to anon, authenticated
  using (public.post_is_live(post_id) or public.is_staff());
create policy post_categories_write on public.post_categories for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy post_tags_select on public.post_tags for select to anon, authenticated
  using (public.post_is_live(post_id) or public.is_staff());
create policy post_tags_write on public.post_tags for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- authors / categories / tags / trainers: public read, staff write
create policy authors_select on public.authors for select to anon, authenticated using (true);
create policy authors_write on public.authors for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy categories_select on public.categories for select to anon, authenticated using (true);
create policy categories_write on public.categories for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy tags_select on public.tags for select to anon, authenticated using (true);
create policy tags_write on public.tags for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy trainers_select on public.trainers for select to anon, authenticated using (true);
create policy trainers_write on public.trainers for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- courses + children
create policy courses_select on public.courses for select to anon, authenticated
  using (status = 'published' or public.is_staff());
create policy courses_insert on public.courses for insert to authenticated
  with check (public.is_staff());
create policy courses_update on public.courses for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy courses_delete on public.courses for delete to authenticated
  using (public.is_staff());

create policy course_modules_select on public.course_modules for select to anon, authenticated
  using (public.course_is_live(course_id) or public.is_staff());
create policy course_modules_write on public.course_modules for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy course_faqs_select on public.course_faqs for select to anon, authenticated
  using (public.course_is_live(course_id) or public.is_staff());
create policy course_faqs_write on public.course_faqs for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy course_batches_select on public.course_batches for select to anon, authenticated
  using (public.course_is_live(course_id) or public.is_staff());
create policy course_batches_write on public.course_batches for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy course_trainers_select on public.course_trainers for select to anon, authenticated
  using (public.course_is_live(course_id) or public.is_staff());
create policy course_trainers_write on public.course_trainers for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- media_assets: staff only
create policy media_assets_staff on public.media_assets for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- slug_history: staff read; admin may correct rows. Normal writes come from the
-- SECURITY DEFINER trigger. Public redirects go through resolve_slug_redirect().
create policy slug_history_select on public.slug_history for select to authenticated
  using (public.is_staff());
create policy slug_history_admin_write on public.slug_history for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- site_settings: public read; editors may update seo.* only; admins everything.
create policy site_settings_select on public.site_settings for select to anon, authenticated
  using (true);
create policy site_settings_editor_update on public.site_settings for update to authenticated
  using (public.current_user_role() = 'content_editor' and key like 'seo.%')
  with check (public.current_user_role() = 'content_editor' and key like 'seo.%');
create policy site_settings_admin_write on public.site_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- profiles: own row (any staff) or all rows (admin); only admin writes.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_admin_write on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
