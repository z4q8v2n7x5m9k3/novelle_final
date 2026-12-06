-- P4: course CMS (C-02..C-11, S-01, S-02).
--
-- 1. public.save_course(...): writes a course and replaces its modules, FAQs, batches and trainer
--    links in ONE transaction, with an optimistic-concurrency check on updated_at (409 in the API).
--    The publish cap trigger (courses_publish_limit) still applies, so publishing a 17th course
--    raises COURSE_LIMIT and nothing is written.
-- 2. public.reorder_courses(ids): sets sort_order for every course in one statement (C-10).
-- 3. Reordering alone no longer bumps courses.updated_at / updated_by, so an editor that is open
--    while someone reorders the list does not get a false "updated by someone else" conflict.
-- All functions are SECURITY INVOKER: RLS decides who may write (staff). anon cannot execute them.

-- ---------------------------------------------------------------------------
-- 3. updated_at that ignores a pure reorder
-- ---------------------------------------------------------------------------
-- Runs after courses_set_audit_fields (triggers fire in name order), so it can also undo the
-- updated_by stamp for a reorder.
create or replace function public.courses_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.updated_at is distinct from old.updated_at then
    -- The statement touched updated_at on purpose (save_course does, so child-only edits count).
    -- The value itself is never trusted.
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

drop trigger if exists courses_set_updated_at on public.courses;
create trigger courses_set_updated_at
  before update on public.courses
  for each row execute function public.courses_set_updated_at();

revoke all on function public.courses_set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. save_course
-- ---------------------------------------------------------------------------
-- p_course keys: title, slug, title_ar, tagline, overview_html, hero_image_url, hero_image_alt,
-- duration, eligibility, certification, fees, category, pill_label, badge, availability, status,
-- published_at, seo_title, seo_description, canonical_url, og_image_url, robots_index,
-- robots_follow. sort_order is set only on create (end of the list) and by reorder_courses().
-- p_modules: [{title, description_html}], p_faqs: [{question, answer_html}],
-- p_batches: [{label, start_date, end_date, schedule_note}], in display order.
-- p_trainer_ids: in display order. The caller validates and sanitises everything first.
-- Errors: 'STALE: ...', 'NOT_FOUND: ...', 'COURSE_LIMIT: ...' (from the cap trigger),
-- unique_violation (23505) on a duplicate slug, check_violation (23514) on bad data.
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
      status, published_at, seo_title, seo_description, canonical_url, og_image_url,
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

revoke all on function public.save_course(uuid, timestamptz, jsonb, jsonb, jsonb, jsonb, uuid[]) from public, anon;
grant execute on function public.save_course(uuid, timestamptz, jsonb, jsonb, jsonb, jsonb, uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. reorder_courses
-- ---------------------------------------------------------------------------
-- p_ids must list every course exactly once, in the new order; sort_order becomes 10, 20, 30…
-- If a course was added or removed since the list was loaded, raises 'STALE' and changes nothing.
create or replace function public.reorder_courses(p_ids uuid[])
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_total integer;
  v_distinct integer;
  v_matched integer;
begin
  select count(*) into v_total from public.courses;
  select count(distinct x) into v_distinct from unnest(coalesce(p_ids, '{}'::uuid[])) as x;
  select count(*) into v_matched from public.courses c where c.id = any (coalesce(p_ids, '{}'::uuid[]));
  if v_distinct <> cardinality(coalesce(p_ids, '{}'::uuid[])) or v_matched <> v_total or v_distinct <> v_total then
    raise exception 'STALE: the course list changed, reload and try again' using errcode = 'P0001';
  end if;

  update public.courses c
     set sort_order = (o.ordinality * 10)::integer
    from unnest(p_ids) with ordinality as o(id, ordinality)
   where c.id = o.id and c.sort_order is distinct from (o.ordinality * 10)::integer;
end;
$$;

revoke all on function public.reorder_courses(uuid[]) from public, anon;
grant execute on function public.reorder_courses(uuid[]) to authenticated, service_role;
