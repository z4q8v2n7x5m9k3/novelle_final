-- Al Novelle: blog CMS and media library support (P3).
-- Requirements: B-01, B-02, B-11, B-12, M-04.
--
-- 1. media_assets.original_name: the uploaded file name, for library search and display.
-- 2. public.media_usage(url): where a stored image is referenced, so the library can block
--    deleting an image that is still in use.
-- 3. public.save_post(...): writes a post and its category/tag links in ONE transaction, with an
--    optimistic-concurrency check on updated_at (409 in the API).
-- Both functions are SECURITY INVOKER: they run with the caller's privileges, so RLS decides
-- what they can read and write (staff only). anon cannot execute them.

alter table public.media_assets
  add column if not exists original_name text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'media_assets_original_name_length'
  ) then
    alter table public.media_assets
      add constraint media_assets_original_name_length
      check (original_name is null or char_length(original_name) <= 255);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- media_usage
-- ---------------------------------------------------------------------------
create or replace function public.media_usage(p_url text)
returns table (entity_type text, entity_id uuid, label text, field text)
language sql
stable
security invoker
set search_path = ''
as $$
  select 'post', p.id, p.title, 'featured image'
    from public.posts p where p.featured_image_url = p_url
  union all
  select 'post', p.id, p.title, 'social image'
    from public.posts p where p.og_image_url = p_url
  union all
  select 'post', p.id, p.title, 'article body'
    from public.posts p where strpos(p.content_html, p_url) > 0
  union all
  select 'course', c.id, c.title, 'hero image'
    from public.courses c where c.hero_image_url = p_url
  union all
  select 'course', c.id, c.title, 'social image'
    from public.courses c where c.og_image_url = p_url
  union all
  select 'course', c.id, c.title, 'overview'
    from public.courses c where strpos(c.overview_html, p_url) > 0
  union all
  select 'course', m.course_id, c.title, 'module: ' || m.title
    from public.course_modules m join public.courses c on c.id = m.course_id
   where strpos(m.description_html, p_url) > 0
  union all
  select 'course', f.course_id, c.title, 'FAQ answer'
    from public.course_faqs f join public.courses c on c.id = f.course_id
   where strpos(f.answer_html, p_url) > 0
  union all
  select 'trainer', t.id, t.name, 'photo'
    from public.trainers t where t.photo_url = p_url
  union all
  select 'author', a.id, a.name, 'photo'
    from public.authors a where a.photo_url = p_url
$$;

revoke all on function public.media_usage(text) from public, anon;
grant execute on function public.media_usage(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- save_post
-- ---------------------------------------------------------------------------
-- p_post keys: title, slug, excerpt, content_html, featured_image_url, featured_image_alt,
-- author_id, status, published_at, read_time, seo_title, seo_description, canonical_url,
-- og_image_url, robots_index, robots_follow. The caller validates and sanitises them first.
-- p_expected_updated_at: the updated_at the editor loaded (null when creating).
-- Errors: 'STALE: ...' when the row changed since it was loaded; 'NOT_FOUND: ...' when it is
-- gone; unique_violation (23505) on a duplicate slug.
create or replace function public.save_post(
  p_id uuid,
  p_expected_updated_at timestamptz,
  p_post jsonb,
  p_category_ids uuid[],
  p_tag_ids uuid[]
)
returns table (id uuid, slug text, updated_at timestamptz, status text, published_at timestamptz)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_current timestamptz;
begin
  if p_id is null then
    insert into public.posts (
      title, slug, excerpt, content_html, featured_image_url, featured_image_alt, author_id,
      status, published_at, read_time, seo_title, seo_description, canonical_url, og_image_url,
      robots_index, robots_follow
    ) values (
      p_post ->> 'title',
      p_post ->> 'slug',
      p_post ->> 'excerpt',
      coalesce(p_post ->> 'content_html', ''),
      p_post ->> 'featured_image_url',
      p_post ->> 'featured_image_alt',
      nullif(p_post ->> 'author_id', '')::uuid,
      coalesce(p_post ->> 'status', 'draft'),
      nullif(p_post ->> 'published_at', '')::timestamptz,
      p_post ->> 'read_time',
      p_post ->> 'seo_title',
      p_post ->> 'seo_description',
      p_post ->> 'canonical_url',
      p_post ->> 'og_image_url',
      coalesce((p_post ->> 'robots_index')::boolean, true),
      coalesce((p_post ->> 'robots_follow')::boolean, true)
    )
    returning public.posts.id into v_id;
  else
    select p.updated_at into v_current from public.posts p where p.id = p_id for update;
    if not found then
      raise exception 'NOT_FOUND: post % does not exist', p_id using errcode = 'P0001';
    end if;
    if p_expected_updated_at is null or v_current <> p_expected_updated_at then
      raise exception 'STALE: post was updated by someone else' using errcode = 'P0001';
    end if;

    update public.posts p set
      title              = p_post ->> 'title',
      slug               = p_post ->> 'slug',
      excerpt            = p_post ->> 'excerpt',
      content_html       = coalesce(p_post ->> 'content_html', ''),
      featured_image_url = p_post ->> 'featured_image_url',
      featured_image_alt = p_post ->> 'featured_image_alt',
      author_id          = nullif(p_post ->> 'author_id', '')::uuid,
      status             = coalesce(p_post ->> 'status', 'draft'),
      published_at       = nullif(p_post ->> 'published_at', '')::timestamptz,
      read_time          = p_post ->> 'read_time',
      seo_title          = p_post ->> 'seo_title',
      seo_description    = p_post ->> 'seo_description',
      canonical_url      = p_post ->> 'canonical_url',
      og_image_url       = p_post ->> 'og_image_url',
      robots_index       = coalesce((p_post ->> 'robots_index')::boolean, true),
      robots_follow      = coalesce((p_post ->> 'robots_follow')::boolean, true)
    where p.id = p_id;
    v_id := p_id;
  end if;

  delete from public.post_categories pc where pc.post_id = v_id;
  insert into public.post_categories (post_id, category_id)
    select v_id, c from unnest(coalesce(p_category_ids, '{}'::uuid[])) as c group by c;

  delete from public.post_tags pt where pt.post_id = v_id;
  insert into public.post_tags (post_id, tag_id)
    select v_id, t from unnest(coalesce(p_tag_ids, '{}'::uuid[])) as t group by t;

  return query
    select p.id, p.slug::text, p.updated_at, p.status, p.published_at
      from public.posts p where p.id = v_id;
end;
$$;

revoke all on function public.save_post(uuid, timestamptz, jsonb, uuid[], uuid[]) from public, anon;
grant execute on function public.save_post(uuid, timestamptz, jsonb, uuid[], uuid[]) to authenticated, service_role;
