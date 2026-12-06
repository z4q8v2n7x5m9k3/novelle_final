-- Al Novelle: core schema (P1).
-- Requirements: B-04, B-05, B-11, B-12, B-14, C-02..C-07, C-10, C-11, S-01, S-02, M-04, A-01.
-- Idempotent where Postgres allows it (IF NOT EXISTS / OR REPLACE / DROP ... IF EXISTS).

set check_function_bodies = off;

-- ---------------------------------------------------------------------------
-- Shared domain: slug rule for every slug column.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                 where t.typname = 'slug' and n.nspname = 'public') then
    create domain public.slug as text
      check (value ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(value) between 1 and 120);
  end if;
end$$;

-- ---------------------------------------------------------------------------
-- Generic trigger functions
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- created_by / updated_by from the JWT subject when there is one (service-role writes leave them as given).
create or replace function public.set_audit_fields()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, uid);
  else
    new.created_by := old.created_by;
  end if;
  new.updated_by := coalesce(uid, new.updated_by);
  return new;
end;
$$;

create or replace function public.set_updated_by()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles (A-01)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  full_name  text,
  role       text not null default 'content_editor'
             check (role in ('admin', 'content_editor')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_role_idx on public.profiles (role);

-- ---------------------------------------------------------------------------
-- authors, categories, tags (B-11)
-- ---------------------------------------------------------------------------
create table if not exists public.authors (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 120),
  slug       public.slug not null unique,
  bio        text,
  photo_url  text,
  photo_alt  text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint authors_photo_alt_required
    check (photo_url is null or char_length(btrim(coalesce(photo_alt, ''))) > 0)
);

create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  slug       public.slug not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tags (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  slug       public.slug not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- posts (B-01..B-06, B-11, B-12, S-01, S-02)
-- Scheduling: status = 'published' with published_at in the future = scheduled.
-- Public visibility is status = 'published' AND published_at <= now() (see RLS).
-- ---------------------------------------------------------------------------
create table if not exists public.posts (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (char_length(btrim(title)) between 1 and 200),
  slug               public.slug not null unique,
  excerpt            text check (excerpt is null or char_length(excerpt) <= 1000),
  content_html       text not null default '',
  featured_image_url text,
  featured_image_alt text,
  author_id          uuid references public.authors (id) on delete set null,
  status             text not null default 'draft' check (status in ('draft', 'published')),
  published_at       timestamptz,
  seo_title          text check (seo_title is null or char_length(seo_title) <= 200),
  seo_description    text check (seo_description is null or char_length(seo_description) <= 400),
  canonical_url      text check (canonical_url is null or canonical_url ~ '^https?://'),
  og_image_url       text,
  robots_index       boolean not null default true,
  robots_follow      boolean not null default true,
  read_time          text,
  created_by         uuid references public.profiles (id) on delete set null,
  updated_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint posts_published_requires_date
    check (status <> 'published' or published_at is not null),
  constraint posts_featured_alt_required
    check (featured_image_url is null or char_length(btrim(coalesce(featured_image_alt, ''))) > 0)
);
create index if not exists posts_author_id_idx on public.posts (author_id);
create index if not exists posts_status_published_at_idx on public.posts (status, published_at desc);
create index if not exists posts_created_by_idx on public.posts (created_by);
create index if not exists posts_updated_by_idx on public.posts (updated_by);

create table if not exists public.post_categories (
  post_id     uuid not null references public.posts (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  primary key (post_id, category_id)
);
create index if not exists post_categories_category_id_idx on public.post_categories (category_id);

create table if not exists public.post_tags (
  post_id uuid not null references public.posts (id) on delete cascade,
  tag_id  uuid not null references public.tags (id) on delete cascade,
  primary key (post_id, tag_id)
);
create index if not exists post_tags_tag_id_idx on public.post_tags (tag_id);

-- ---------------------------------------------------------------------------
-- trainers (C-05)
-- ---------------------------------------------------------------------------
create table if not exists public.trainers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  slug        public.slug not null unique,
  credentials text,
  bio         text,
  photo_url   text,
  photo_alt   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint trainers_photo_alt_required
    check (photo_url is null or char_length(btrim(coalesce(photo_alt, ''))) > 0)
);

-- ---------------------------------------------------------------------------
-- courses (C-01..C-03, C-09..C-13)
-- title_ar / pill_label / badge / availability keep the fields the current
-- /courses design renders (src/data/courses.ts), so P4 can reach visual parity.
-- ---------------------------------------------------------------------------
create table if not exists public.courses (
  id               uuid primary key default gen_random_uuid(),
  slug             public.slug not null unique,
  title            text not null check (char_length(btrim(title)) between 1 and 200),
  title_ar         text,
  tagline          text check (tagline is null or char_length(tagline) <= 500),
  overview_html    text not null default '',
  hero_image_url   text,
  hero_image_alt   text,
  duration         text,
  eligibility      text,
  certification    text,
  fees             text,
  category         text check (category is null or char_length(category) <= 80),
  pill_label       text,
  badge            text,
  availability     text,
  sort_order       integer not null default 0,
  status           text not null default 'draft' check (status in ('draft', 'published')),
  published_at     timestamptz,
  seo_title        text check (seo_title is null or char_length(seo_title) <= 200),
  seo_description  text check (seo_description is null or char_length(seo_description) <= 400),
  canonical_url    text check (canonical_url is null or canonical_url ~ '^https?://'),
  og_image_url     text,
  robots_index     boolean not null default true,
  robots_follow    boolean not null default true,
  created_by       uuid references public.profiles (id) on delete set null,
  updated_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint courses_published_requires_date
    check (status <> 'published' or published_at is not null),
  constraint courses_hero_alt_required
    check (hero_image_url is null or char_length(btrim(coalesce(hero_image_alt, ''))) > 0)
);
create index if not exists courses_status_sort_idx on public.courses (status, sort_order);
create index if not exists courses_published_at_idx on public.courses (published_at);
create index if not exists courses_category_idx on public.courses (category);
create index if not exists courses_created_by_idx on public.courses (created_by);
create index if not exists courses_updated_by_idx on public.courses (updated_by);

create table if not exists public.course_trainers (
  course_id  uuid not null references public.courses (id) on delete cascade,
  trainer_id uuid not null references public.trainers (id) on delete cascade,
  position   integer not null default 0 check (position >= 0),
  primary key (course_id, trainer_id)
);
create index if not exists course_trainers_trainer_id_idx on public.course_trainers (trainer_id);

create table if not exists public.course_modules (
  id               uuid primary key default gen_random_uuid(),
  course_id        uuid not null references public.courses (id) on delete cascade,
  title            text not null check (char_length(btrim(title)) between 1 and 200),
  description_html text not null default '',
  position         integer not null check (position >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint course_modules_position_key unique (course_id, position) deferrable initially deferred
);
create index if not exists course_modules_course_id_idx on public.course_modules (course_id);

create table if not exists public.course_faqs (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses (id) on delete cascade,
  question    text not null check (char_length(btrim(question)) between 1 and 300),
  answer_html text not null,
  position    integer not null check (position >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint course_faqs_position_key unique (course_id, position) deferrable initially deferred
);
create index if not exists course_faqs_course_id_idx on public.course_faqs (course_id);

create table if not exists public.course_batches (
  id            uuid primary key default gen_random_uuid(),
  course_id     uuid not null references public.courses (id) on delete cascade,
  label         text not null check (char_length(btrim(label)) between 1 and 120),
  start_date    date not null,
  end_date      date,
  schedule_note text,
  position      integer not null default 0 check (position >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint course_batches_dates_check check (end_date is null or end_date >= start_date)
);
create index if not exists course_batches_course_id_idx on public.course_batches (course_id, start_date);

-- ---------------------------------------------------------------------------
-- media_assets (M-04)
-- ---------------------------------------------------------------------------
create table if not exists public.media_assets (
  id           uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  public_url   text not null,
  width        integer check (width is null or width > 0),
  height       integer check (height is null or height > 0),
  bytes        integer check (bytes is null or bytes > 0),
  alt          text,
  uploaded_by  uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists media_assets_uploaded_by_idx on public.media_assets (uploaded_by);

-- ---------------------------------------------------------------------------
-- slug_history (B-14)
-- ---------------------------------------------------------------------------
create table if not exists public.slug_history (
  id          uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('post', 'course')),
  old_slug    public.slug not null,
  entity_id   uuid not null,
  created_at  timestamptz not null default now(),
  constraint slug_history_entity_old_slug_key unique (entity_type, old_slug)
);
create index if not exists slug_history_entity_idx on public.slug_history (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- site_settings
-- ---------------------------------------------------------------------------
create table if not exists public.site_settings (
  key        text primary key check (key ~ '^[a-z0-9_]+(\.[a-z0-9_]+)*$'),
  value      jsonb not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index if not exists site_settings_updated_by_idx on public.site_settings (updated_by);

-- ---------------------------------------------------------------------------
-- Role helpers (SECURITY DEFINER so policies don't recurse through profiles RLS)
-- ---------------------------------------------------------------------------
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.role from public.profiles p where p.id = auth.uid();
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('admin', 'content_editor'), false);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'admin', false);
$$;

-- ---------------------------------------------------------------------------
-- New auth user -> profile. Role comes ONLY from raw_app_meta_data (service-role settable);
-- raw_user_meta_data is user-controlled and is never trusted for role.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested text := new.raw_app_meta_data ->> 'role';
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    case when requested in ('admin', 'content_editor') then requested else 'content_editor' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Last-admin protection
-- ---------------------------------------------------------------------------
create or replace function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role = 'admin'
     and (tg_op = 'DELETE' or new.role <> 'admin') then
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

drop trigger if exists profiles_protect_last_admin on public.profiles;
create trigger profiles_protect_last_admin
  before update of role or delete on public.profiles
  for each row execute function public.protect_last_admin();

-- ---------------------------------------------------------------------------
-- Course cap: at most 16 published courses (C-11). Serialised by an advisory lock.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_course_publish_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  published_count integer;
begin
  if new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    perform pg_advisory_xact_lock(hashtext('public.courses.publish_limit'));
    select count(*) into published_count
      from public.courses
     where status = 'published' and id <> new.id;
    if published_count >= 16 then
      raise exception 'COURSE_LIMIT: maximum 16 published courses'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists courses_publish_limit on public.courses;
create trigger courses_publish_limit
  before insert or update of status on public.courses
  for each row execute function public.enforce_course_publish_limit();

-- Default published_at when publishing without a date (keeps the CHECK satisfied).
create or replace function public.default_published_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists posts_default_published_at on public.posts;
create trigger posts_default_published_at
  before insert or update on public.posts
  for each row execute function public.default_published_at();

drop trigger if exists courses_default_published_at on public.courses;
create trigger courses_default_published_at
  before insert or update on public.courses
  for each row execute function public.default_published_at();

-- ---------------------------------------------------------------------------
-- Slug history (B-14): old slug -> entity; a slug that becomes live again is removed
-- from history so redirects never loop or shadow a live page.
-- ---------------------------------------------------------------------------
create or replace function public.track_slug_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  kind text := tg_argv[0];
begin
  delete from public.slug_history
   where entity_type = kind and old_slug = new.slug;

  if tg_op = 'UPDATE' and old.slug is distinct from new.slug then
    insert into public.slug_history (entity_type, old_slug, entity_id)
    values (kind, old.slug, new.id)
    on conflict (entity_type, old_slug)
      do update set entity_id = excluded.entity_id, created_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists posts_slug_history on public.posts;
create trigger posts_slug_history
  after insert or update of slug on public.posts
  for each row execute function public.track_slug_history('post');

drop trigger if exists courses_slug_history on public.courses;
create trigger courses_slug_history
  after insert or update of slug on public.courses
  for each row execute function public.track_slug_history('course');

-- Entity deleted -> its redirects go too (B-03: deleted article returns 404).
create or replace function public.clear_slug_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.slug_history where entity_type = tg_argv[0] and entity_id = old.id;
  return old;
end;
$$;

drop trigger if exists posts_clear_slug_history on public.posts;
create trigger posts_clear_slug_history
  after delete on public.posts
  for each row execute function public.clear_slug_history('post');

drop trigger if exists courses_clear_slug_history on public.courses;
create trigger courses_clear_slug_history
  after delete on public.courses
  for each row execute function public.clear_slug_history('course');

-- Public redirect lookup: returns the current slug only if the target is publicly live.
create or replace function public.resolve_slug_redirect(p_entity_type text, p_slug text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case p_entity_type
           when 'post' then (
             select p.slug::text from public.posts p
              where p.id = h.entity_id and p.status = 'published' and p.published_at <= now())
           when 'course' then (
             select c.slug::text from public.courses c
              where c.id = h.entity_id and c.status = 'published')
         end
    from public.slug_history h
   where h.entity_type = p_entity_type and h.old_slug::text = p_slug
   limit 1;
$$;

-- ---------------------------------------------------------------------------
-- updated_at / audit triggers
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'authors', 'categories', 'tags', 'posts', 'trainers', 'courses',
    'course_modules', 'course_faqs', 'course_batches', 'site_settings'
  ] loop
    execute format('drop trigger if exists %I on public.%I', t || '_set_updated_at', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;

  drop trigger if exists site_settings_set_updated_by on public.site_settings;
  create trigger site_settings_set_updated_by
    before insert or update on public.site_settings
    for each row execute function public.set_updated_by();

  foreach t in array array['posts', 'courses'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_set_audit_fields', t);
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.set_audit_fields()',
      t || '_set_audit_fields', t);
  end loop;
end$$;
