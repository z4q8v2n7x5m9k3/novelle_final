-- QA fixes 3, 5 and 11, and exact settings restore for the e2e suite (DECISIONS #102, #104, #105, #106).
-- Requirements: B-11, C-13, S-02, D-06.

-- ---------------------------------------------------------------------------
-- 1. Social share image alt text (C-13)
-- ---------------------------------------------------------------------------
alter table public.posts   add column if not exists og_image_alt text;
alter table public.courses add column if not exists og_image_alt text;
alter table public.posts   drop constraint if exists posts_og_alt_required;
alter table public.posts   add constraint posts_og_alt_required
  check (og_image_url is null or char_length(btrim(coalesce(og_image_alt, ''))) > 0);
alter table public.courses drop constraint if exists courses_og_alt_required;
alter table public.courses add constraint courses_og_alt_required
  check (og_image_url is null or char_length(btrim(coalesce(og_image_alt, ''))) > 0);

-- ---------------------------------------------------------------------------
-- 2. Drafts can hold a publish date (B-11)
-- ---------------------------------------------------------------------------
-- A draft with a date used to mean "was public once". That is now recorded separately.
alter table public.posts add column if not exists unpublished_at timestamptz;

create or replace function private.track_post_unpublish()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' then
    new.unpublished_at := null;
  elsif old.status = 'published' and old.published_at <= now() then
    new.unpublished_at := now();
  else
    new.unpublished_at := old.unpublished_at;
  end if;
  return new;
end;
$$;
revoke all on function private.track_post_unpublish() from public, anon, authenticated;

-- Existing drafts with a date were unpublished under the old rule (before the trigger exists).
update public.posts set unpublished_at = updated_at where status = 'draft' and published_at is not null and unpublished_at is null;

drop trigger if exists posts_track_unpublish on public.posts;
create trigger posts_track_unpublish
  before update on public.posts
  for each row execute function private.track_post_unpublish();

-- ---------------------------------------------------------------------------
-- 3. save_post / save_course store og_image_alt (otherwise unchanged from 0800 / 0900)
-- ---------------------------------------------------------------------------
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
      status, published_at, read_time, seo_title, seo_description, canonical_url, og_image_url, og_image_alt,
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
      p_post ->> 'og_image_alt',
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
      og_image_alt       = p_post ->> 'og_image_alt',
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

create or replace function public.save_course(
  p_id uuid,
  p_expected_updated_at timestamptz,
  p_course jsonb,
  p_modules jsonb,
  p_faqs jsonb,
  p_batches jsonb,
  p_trainer_ids uuid[]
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
    insert into public.courses (
      title, slug, title_ar, tagline, overview_html, hero_image_url, hero_image_alt, duration,
      eligibility, certification, fees, category, pill_label, badge, availability, sort_order,
      status, published_at, seo_title, seo_description, canonical_url, og_image_url, og_image_alt,
      robots_index, robots_follow
    ) values (
      p_course ->> 'title',
      p_course ->> 'slug',
      p_course ->> 'title_ar',
      p_course ->> 'tagline',
      coalesce(p_course ->> 'overview_html', ''),
      p_course ->> 'hero_image_url',
      p_course ->> 'hero_image_alt',
      p_course ->> 'duration',
      p_course ->> 'eligibility',
      p_course ->> 'certification',
      p_course ->> 'fees',
      p_course ->> 'category',
      p_course ->> 'pill_label',
      p_course ->> 'badge',
      p_course ->> 'availability',
      (select coalesce(max(c.sort_order), 0) + 10 from public.courses c),
      coalesce(p_course ->> 'status', 'draft'),
      nullif(p_course ->> 'published_at', '')::timestamptz,
      p_course ->> 'seo_title',
      p_course ->> 'seo_description',
      p_course ->> 'canonical_url',
      p_course ->> 'og_image_url',
      p_course ->> 'og_image_alt',
      coalesce((p_course ->> 'robots_index')::boolean, true),
      coalesce((p_course ->> 'robots_follow')::boolean, true)
    )
    returning public.courses.id into v_id;
  else
    select c.updated_at into v_current from public.courses c where c.id = p_id for update;
    if not found then
      raise exception 'NOT_FOUND: course % does not exist', p_id using errcode = 'P0001';
    end if;
    if p_expected_updated_at is null or v_current <> p_expected_updated_at then
      raise exception 'STALE: course was updated by someone else' using errcode = 'P0001';
    end if;

    update public.courses c set
      title           = p_course ->> 'title',
      slug            = p_course ->> 'slug',
      title_ar        = p_course ->> 'title_ar',
      tagline         = p_course ->> 'tagline',
      overview_html   = coalesce(p_course ->> 'overview_html', ''),
      hero_image_url  = p_course ->> 'hero_image_url',
      hero_image_alt  = p_course ->> 'hero_image_alt',
      duration        = p_course ->> 'duration',
      eligibility     = p_course ->> 'eligibility',
      certification   = p_course ->> 'certification',
      fees            = p_course ->> 'fees',
      category        = p_course ->> 'category',
      pill_label      = p_course ->> 'pill_label',
      badge           = p_course ->> 'badge',
      availability    = p_course ->> 'availability',
      status          = coalesce(p_course ->> 'status', 'draft'),
      published_at    = nullif(p_course ->> 'published_at', '')::timestamptz,
      seo_title       = p_course ->> 'seo_title',
      seo_description = p_course ->> 'seo_description',
      canonical_url   = p_course ->> 'canonical_url',
      og_image_url    = p_course ->> 'og_image_url',
      og_image_alt    = p_course ->> 'og_image_alt',
      robots_index    = coalesce((p_course ->> 'robots_index')::boolean, true),
      robots_follow   = coalesce((p_course ->> 'robots_follow')::boolean, true),
      -- Child-only edits (a reordered module) must still move updated_at: touch it explicitly.
      updated_at      = clock_timestamp()
    where c.id = p_id;
    v_id := p_id;
  end if;

  -- Children are replaced as a whole; array order = position.
  delete from public.course_modules m where m.course_id = v_id;
  insert into public.course_modules (course_id, title, description_html, position)
    select v_id, e.value ->> 'title', coalesce(e.value ->> 'description_html', ''), (e.ordinality - 1)::integer
      from jsonb_array_elements(coalesce(p_modules, '[]'::jsonb)) with ordinality as e(value, ordinality);

  delete from public.course_faqs f where f.course_id = v_id;
  insert into public.course_faqs (course_id, question, answer_html, position)
    select v_id, e.value ->> 'question', e.value ->> 'answer_html', (e.ordinality - 1)::integer
      from jsonb_array_elements(coalesce(p_faqs, '[]'::jsonb)) with ordinality as e(value, ordinality);

  delete from public.course_batches b where b.course_id = v_id;
  insert into public.course_batches (course_id, label, start_date, end_date, schedule_note, position)
    select v_id, e.value ->> 'label', (e.value ->> 'start_date')::date,
           nullif(e.value ->> 'end_date', '')::date, e.value ->> 'schedule_note', (e.ordinality - 1)::integer
      from jsonb_array_elements(coalesce(p_batches, '[]'::jsonb)) with ordinality as e(value, ordinality);

  delete from public.course_trainers ct where ct.course_id = v_id;
  insert into public.course_trainers (course_id, trainer_id, position)
    select v_id, t.trainer_id, (min(t.ordinality) - 1)::integer
      from unnest(coalesce(p_trainer_ids, '{}'::uuid[])) with ordinality as t(trainer_id, ordinality)
     group by t.trainer_id;

  return query
    select c.id, c.slug::text, c.updated_at, c.status, c.published_at
      from public.courses c where c.id = v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Contact page map (was hardcoded in the page)
-- ---------------------------------------------------------------------------
insert into public.site_settings (key, value)
values ('contact.map_embed_url', to_jsonb('https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3630.732958742871!2d54.3725!3d24.4935!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3e5e6659c25f4b0f%3A0x6b1cfb1c1e0e5a9!2sAl%20Zahiyah%20-%20Abu%20Dhabi!5e0!3m2!1sen!2sae!4v1700000000000!5m2!1sen!2sae'::text))
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 5. Trusted maintenance may restore an exact site_settings.updated_at (as 0910 does for courses)
-- ---------------------------------------------------------------------------
-- Staff sessions never control it, so the stale-edit check stays trustworthy.
create or replace function private.site_settings_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not (current_user in ('service_role', 'postgres') and new.updated_at is distinct from old.updated_at) then
    new.updated_at := now();
  end if;
  return new;
end;
$$;
revoke all on function private.site_settings_set_updated_at() from public, anon, authenticated;
drop trigger if exists site_settings_set_updated_at on public.site_settings;
create trigger site_settings_set_updated_at
  before update on public.site_settings
  for each row execute function private.site_settings_set_updated_at();
