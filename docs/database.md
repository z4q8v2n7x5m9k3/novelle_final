# Database

Supabase Postgres 17. Source of truth: `supabase/migrations/`.

| Migration | Contents |
|---|---|
| `20261206000100_schema.sql` | Tables, `slug` domain, role helpers, triggers, redirect lookup |
| `20261206000200_rls.sql` | Grants and row-level security policies |
| `20261206000300_storage.sql` | `media` storage bucket |
| `20261206000400_security_hardening.sql` | Policy helpers moved to schema `private`; redirect lookup service-role only; policies rewritten for the performance advisor |
| `20261206000500_rate_limits.sql` | `private.rate_limits` table, `hit_rate_limit()` and `rate_limit_retry_after()` (service role only) for login and reset throttling |
| `20261206000510_rate_limits_deny_policy.sql` | Explicit deny-all policy on `private.rate_limits` for anon and authenticated (silences advisor INFO 0008) |
| `20261206000600_profiles_self_service.sql` | Staff may edit their own `full_name`; `full_name` at most 120 characters; a trigger blocks non-admins from changing id, email, role or created_at |
| `20261206000700_sync_profile_role.sql` | AFTER UPDATE trigger on `auth.users` that copies `raw_app_meta_data.role` (admin or content_editor only) to `profiles.role` once Auth stores it; the last-admin guard still applies (A-01, A-07; DECISIONS #45) |
| `20261206000800_blog_cms.sql` | `media_assets.original_name`; `media_usage(url)` (where an image is referenced); `save_post(...)` (post plus category and tag links in one transaction, with an `updated_at` concurrency check). Both functions are SECURITY INVOKER, executable by authenticated and service role, not anon (B-01, B-02, B-11, M-04) |
| `20261206000900_course_cms.sql` | `save_course(...)` (course plus modules, FAQs, batches and trainer links in one transaction, with an `updated_at` concurrency check; the publish cap still applies); `reorder_courses(ids)` (whole listing order in one statement); `courses_set_updated_at()` no longer bumps `updated_at` / `updated_by` for a pure reorder. SECURITY INVOKER, authenticated and service role only (C-02..C-11, S-01, S-02; DECISIONS #71) |
| `20261206000910_course_updated_at_maintenance.sql` | `courses_set_updated_at()` keeps an explicit `updated_at` when the statement runs as `service_role` or `postgres` (exact restores, data repair); staff sessions still always get the server clock (C-11, S-04; DECISIONS #79) |
| `20261206001000_save_settings.sql` | `save_settings(items jsonb)`: saves several `site_settings` keys in one transaction with an `updated_at` check per key. Checks the role before RLS (content editors `seo.*` only), so a forbidden key is `FORBIDDEN:<key>` (42501) rather than a silent no-op; a missing key is `MISSING:<key>` (P0002); a stale one `STALE:<key>` (P0001) and the whole save rolls back. SECURITY INVOKER, authenticated only (P5; DECISIONS #84) |
| `20261207000100_access_hardening.sql` | No default role for new users; restrictive policies on all 16 tables that require aal2 from users with a verified MFA factor (A-01, A-05, A-10; DECISIONS #100, #101) |
| `20261207000200_content_fields.sql` | `og_image_alt`, `posts.unpublished_at`, `contact.map_embed_url`, exact `site_settings.updated_at` restore for the service role (B-11, C-13, D-06; DECISIONS #102–#106) |

**Cloud project:** `al-novelle` (ref `apabrtqzwtwzkdttqaiq`, region `ap-south-1`). All fifteen migrations are applied, and `supabase_migrations.schema_migrations` carries the same versions as the files, so `supabase db push` sees nothing pending. Supabase security advisor: 0 findings. Performance advisor: only "unused index" notes (INFO), which are expected on an empty database. Those are the foreign-key and filter indexes and are kept on purpose.

Every migration is re-runnable (`IF NOT EXISTS`, `OR REPLACE`, `DROP … IF EXISTS`), and this is tested.

Generated types live in `src/types/database.ts`. `npm run db:types:offline` emits the same format and ordering as `supabase gen types` (checked against the cloud project in P2). Validation schemas live in `src/lib/validation/`. Public reads go through `src/lib/data/public.ts`.

## Entity overview

```
auth.users ──1:1──> profiles (role: admin | content_editor | null)
                       │ created_by / updated_by / uploaded_by (SET NULL)
                       ▼
authors ──1:n──> posts <──n:m──> categories      (post_categories)
                   └────n:m──> tags              (post_tags)

trainers <──n:m── courses ──1:n──> course_modules  (ordered by position)
     (course_trainers)    ├──1:n──> course_faqs     (ordered by position)
                          └──1:n──> course_batches  (ordered by start_date)

slug_history (entity_type post|course, old_slug → entity_id)
media_assets (Storage objects in bucket 'media')
site_settings (key → jsonb)
```

## Conventions
- **Primary keys:** `uuid default gen_random_uuid()`. The link tables and `site_settings` use natural keys instead.
- **Timestamps:** `timestamptz`. `updated_at` is maintained by the `set_updated_at` trigger.
- **Slugs:** every slug uses the `public.slug` domain, `^[a-z0-9]+(?:-[a-z0-9]+)*$` with a length of 1–120 characters. Slugs are unique per table.
- **Image alt text:** wherever an image URL is set, its alt text is required (CHECK constraint).
- **Indexes:** every foreign key, slug, and `status`/`published_at` filter is indexed.

## Tables

### profiles
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | FK `auth.users(id)` ON DELETE CASCADE |
| email | text NOT NULL | Copied from `auth.users` at creation |
| full_name | text | From `raw_user_meta_data.full_name`; at most 120 characters; the user can edit it on Account |
| role | text NULL | `admin` \| `content_editor`; null (the default) means no staff access |
| created_at, updated_at | timestamptz | |

Created by the `on_auth_user_created` trigger. The role is read **only** from `raw_app_meta_data->>'role'`, which only the service role can set. `raw_user_meta_data` is never used for the role.

### authors · categories · tags
| Table | Columns |
|---|---|
| authors | id, name (1–120), slug (unique), bio, photo_url, photo_alt (required when photo_url is set), created_at, updated_at |
| categories | id, name (1–80), slug (unique), created_at, updated_at |
| tags | id, name (1–80), slug (unique), created_at, updated_at |

### posts
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| title | text NOT NULL | 1–200 characters |
| slug | slug UNIQUE | Changes are recorded in `slug_history` |
| excerpt | text | ≤ 1000 characters |
| content_html | text NOT NULL | Sanitised HTML (`src/lib/sanitize.ts`) |
| featured_image_url, featured_image_alt | text | Alt required when a URL is set |
| author_id | uuid | FK authors ON DELETE SET NULL |
| status | text | `draft` \| `published` |
| published_at | timestamptz | Required when published; `now()` if omitted |
| seo_title (≤200), seo_description (≤400), canonical_url (http/https), og_image_url, og_image_alt (required with an image) | text | S-01, S-02 |
| robots_index, robots_follow | boolean | Default true |
| read_time | text | Display only, e.g. "6 min read" |
| created_by, updated_by | uuid | FK profiles ON DELETE SET NULL; stamped from the JWT |
| created_at, updated_at | timestamptz | |

### post_categories · post_tags
These are link tables with composite primary keys. They cascade when either side is deleted.

### trainers
id, name, slug (unique), credentials, bio, photo_url, photo_alt (required when photo_url is set), created_at, updated_at.

### courses
| Column | Type | Notes |
|---|---|---|
| id, slug (unique), title (1–200) | | |
| title_ar, pill_label, badge, availability | text | Fields the current `/courses` design renders |
| tagline (≤500), overview_html | text | Overview is sanitised HTML |
| hero_image_url, hero_image_alt | text | Alt required when a URL is set |
| duration, eligibility, certification, fees | text | Fees are free text, e.g. "AED 2,500 + VAT" |
| category | text | The grouping used by `src/data/courses.ts` |
| sort_order | integer | Listing order (C-10) |
| status, published_at | | Same rules as posts |
| SEO columns | | Same as posts |
| created_by, updated_by, created_at, updated_at | | |

### course_trainers · course_modules · course_faqs · course_batches
| Table | Columns | Ordering |
|---|---|---|
| course_trainers | course_id, trainer_id (composite PK), position | position |
| course_modules | id, course_id, title, description_html, position | UNIQUE (course_id, position) **DEFERRABLE INITIALLY DEFERRED**, so a reorder can swap positions in one transaction |
| course_faqs | id, course_id, question, answer_html, position | Same deferrable unique constraint |
| course_batches | id, course_id, label, start_date, end_date (≥ start_date), schedule_note, position | start_date. The public read hides batches that have ended |

All of these cascade when their course is deleted.

### media_assets
id, storage_path (unique), public_url, width, height, bytes, alt, original_name (≤ 255, the uploaded file name, for search), uploaded_by (FK profiles ON DELETE SET NULL), created_at. Objects live at `media/YYYY/MM/<uuid>-<slug>.webp` in the `media` bucket.

### slug_history
id, entity_type (`post` \| `course`), old_slug, entity_id, created_at. UNIQUE (entity_type, old_slug).

### site_settings
key (PK, dotted lowercase), value (jsonb), updated_by, updated_at.

Every key and its value shape is defined (zod, one schema per key) in `src/lib/validation/settings.ts`; defaults (the values the site showed before P5) in `src/lib/settings/defaults.ts`. `npm run db:seed` inserts any missing key and never overwrites an edited one. Keys:
- `brand.name`
- `contact.phone`, `contact.whatsapp` (digits), `contact.email`, `contact.address`, `contact.map_url`, `contact.map_embed_url`, `contact.hours` (seven days, Monday first: `{ day, closed, opens, closes }`, 24-hour times)
- `social.links` (`instagram`, `facebook`, `linkedin`, `youtube`, `tiktok`; null = hidden)
- `business.info` (legal name, trade licence, structured address, logo, latitude/longitude, `addressConfirmed`: LocalBusiness data, address and hours are published in JSON-LD only once this is true, S-09)
- `homepage.content` (hero tagline, two title lines, description, background image; statement section image)
- `seo.default_title`, `seo.default_description`, `seo.title_template` (contains `%s` once), `seo.default_og_image` (`{ url, alt }`)
- `seo.page.home|about|courses|blog|gallery|contact` (`{ title, description, ogImage, index }`; blank fields fall back to the page's built-in title and description)

Admins edit the non-`seo.` keys on **/admin/settings**; admins and content editors edit `seo.*` on **/admin/seo**. Both save through `save_settings`. Public pages read the settings through `getSiteSettings()` (cached with tag `settings`; every save expires the tag and revalidates the layout, sitemap and robots).

## Scheduling model (B-05)
A post or course is **scheduled** when `status = 'published'` and `published_at > now()`.

Public visibility is `status = 'published' AND published_at <= now()`. That condition is enforced in RLS and repeated in `src/lib/data/public.ts`.

No cron job or redeploy is needed. The blog pages are ISR with `revalidate = 60` and read the database directly when they regenerate (no second cache layer), so a scheduled post appears within about a minute of its time. Admin saves revalidate the pages at once (DECISIONS #52, #65). The e2e suite proves it with a post scheduled 90 s ahead.

Courses are publicly visible when `status = 'published'`, as the spec requires. Publishing without a date stamps `published_at = now()`.

## Functions
| Function | Security | Purpose |
|---|---|---|
| `private.current_user_role()` | DEFINER, STABLE | Role of `auth.uid()`; null for anon |
| `private.is_staff()`, `private.is_admin()` | DEFINER, STABLE | Policy helpers (avoid recursion through `profiles`' RLS) |
| `private.post_is_live(uuid)`, `private.course_is_live(uuid)` | DEFINER, STABLE | Child-row visibility in policies |
| `public.hit_rate_limit(key, window_seconds, max_hits)` → boolean | DEFINER, VOLATILE | Records one hit in a fixed window and returns whether it is still within `max_hits`. Cleans out expired windows as it goes. **Service role only**, used by `src/lib/auth/rate-limit.ts` |
| `public.rate_limit_retry_after(key, window_seconds)` → integer | DEFINER, STABLE | Seconds until the key's current window ends (for "try again in X minutes"). **Service role only** |
| `public.media_usage(url)` → (entity_type, entity_id, label, field) | INVOKER, STABLE | Every post featured/social/inline image, author photo and course image that uses the URL. The media library blocks deleting an image while this returns rows (409 `IN_USE`, M-04) |
| `public.save_post(id, expected_updated_at, post jsonb, category_ids, tag_ids)` | INVOKER, VOLATILE | Inserts or updates a post and replaces its category and tag links in one transaction. Raises `STALE` when `updated_at` differs from the expected value (409 in the API) and `NOT_FOUND` for a missing id. RLS decides who may write (staff) |
| `public.save_course(id, expected_updated_at, course jsonb, modules jsonb, faqs jsonb, batches jsonb, trainer_ids uuid[])` → (id, slug, updated_at, status, published_at) | INVOKER, VOLATILE | Inserts or updates a course and replaces its modules, FAQs, batches and trainer links (in display order) in one transaction. New courses go to the end of the list. Raises `STALE` (409), `NOT_FOUND`, `COURSE_LIMIT` from the cap trigger (409, nothing written), 23505 on a duplicate slug and 23503 for an unknown trainer. RLS decides who may write (staff) |
| `public.save_settings(items jsonb)` → setof site_settings | INVOKER, VOLATILE | Updates each `{ key, value, expected_updated_at }` in one transaction. Errors: 42501 (not signed in, or an editor saving a non-`seo.` key), P0002 `MISSING:<key>`, P0001 `STALE:<key>` (409 in the API), 22023 malformed items. Authenticated only (P5) |
| `public.reorder_courses(ids uuid[])` | INVOKER, VOLATILE | Sets `sort_order` = position × 10 for every course. The list must contain every course exactly once, otherwise `STALE` and nothing changes (C-10) |
| `private.sync_profile_role_from_app_metadata()` | DEFINER | Trigger function for `on_auth_user_app_metadata_updated` |
| `public.resolve_slug_redirect(entity_type, slug)` | DEFINER, STABLE | Permanent-redirect lookup (the page answers 308, DECISIONS #56). Returns the current slug only if the target is live; never errors on bad input. **Executable by `service_role` only**. The site calls it from server code (`src/lib/data/public.ts`) |

The schema `private` is not exposed through the REST API. `anon` and `authenticated` keep USAGE and EXECUTE on it because policies evaluate the helpers as the querying role. No SECURITY DEFINER function in `public` is executable by `anon` or `authenticated`; `tests/db/rls.test.ts` asserts this.

## Triggers
| Trigger | Table | Behaviour |
|---|---|---|
| `on_auth_user_created` | auth.users | Creates the profile. Role comes from app_metadata only |
| `on_auth_user_app_metadata_updated` | auth.users | When `raw_app_meta_data.role` changes to admin or content_editor, updates `profiles.role` (Auth writes app_metadata after the insert) |
| `profiles_guard_self_update` | profiles | `private.guard_profile_self_update`: a non-admin user may change only `full_name` on their own row (`PROFILE_FIELDS`, 42501) |
| `profiles_protect_last_admin` | profiles | Blocks demoting or deleting the last admin, including through a cascade from `auth.users` (`LAST_ADMIN`) |
| `courses_set_updated_at` | courses | Stamps `updated_at`, except when only `sort_order` changed (a reorder), in which case it also restores `updated_by` (migration 0900, DECISIONS #71). As `service_role` / `postgres`, an explicitly set `updated_at` is kept (migration 0910, DECISIONS #79) |
| `courses_publish_limit` | courses | Rejects a change that would make more than 16 courses published (`COURSE_LIMIT: maximum 16 published courses`). Serialised by `pg_advisory_xact_lock`; applies to every role, including service role and owner |
| `*_default_published_at` | posts, courses | Publishing without a date sets `published_at = now()` |
| `*_slug_history` | posts, courses | On a slug change, records the old slug. Removes any history row equal to the new slug, so redirects can't loop or shadow a live page. Chains collapse because history maps old slug to entity |
| `*_clear_slug_history` | posts, courses | Deleting an entity removes its redirects (B-03: the URL returns 404) |
| `*_set_updated_at` | 11 tables | `updated_at = now()` |
| `*_set_audit_fields` | posts, courses | `created_by` / `updated_by` from the JWT |
| `site_settings_set_updated_by` | site_settings | `updated_by` from the JWT |

## Grants and RLS
- Default privileges are revoked from `anon` and `authenticated`, then granted back table by table.
- RLS is **enabled and forced on all 16 tables**, with **61 policies** (plus the restrictive deny policy on `private.rate_limits`). Write access is split into separate insert, update and delete policies so no role and action pair has overlapping permissive policies. `auth.uid()` and the helpers are wrapped in `(select …)` so they run once per statement.
- `service_role` bypasses RLS and is used only by server code (`src/lib/supabase/admin.ts`, which starts with `import 'server-only'`).

Key: **S** select · **I** insert · **U** update · **D** delete · — none

| Table | anon | content_editor | admin |
|---|---|---|---|
| posts | S live only | SIUD (incl. drafts and scheduled) | SIUD |
| post_categories, post_tags | S where the post is live | SIUD | SIUD |
| authors, categories, tags, trainers | S | SIUD | SIUD |
| courses | S published only | SIUD | SIUD |
| course_modules, course_faqs, course_batches, course_trainers | S where the course is published | SIUD | SIUD |
| media_assets | — | SIUD | SIUD |
| slug_history | — (server uses `resolve_slug_redirect()` with the service role) | S (writes only via trigger) | SIUD |
| site_settings | S | S, U where `key LIKE 'seo.%'` | SIUD |
| profiles | — | S own row, U own `full_name` only | SIUD (last-admin guard applies) |

Anon holds no INSERT, UPDATE, DELETE or TRUNCATE privilege on any table, and the tests check this.

## Storage
The bucket `media` is public-read, has an 8 MB limit, and accepts `image/webp` only.

There are **no** insert, update or delete policies on `storage.objects` for anon or authenticated. Uploads go only through `POST /api/admin/media` (staff only, 60 per 10 minutes per user). It checks magic bytes (JPEG, PNG, WebP), rejects anything over 8 MB, re-encodes to WebP with sharp (max 2000 px, EXIF and GPS stripped, orientation applied) and writes with the service role (DECISIONS #15). Deletes go through `DELETE /api/admin/media/{id}`, which refuses while `media_usage` finds a reference.

## Tests
`npm run test:db` runs `tests/db/`:
- the RLS matrix for every table, role and operation;
- scheduled visibility;
- the course cap, including two concurrency tests;
- slug history;
- last-admin protection;
- role escalation;
- storage;
- seed idempotency;
- the rate limiter (window, max hits, retry-after, no client access);
- profile self-service (own name only, no role change);
- blog CMS (`blog-cms.test.ts`): `save_post` transaction, stale-write `STALE`, slug clash, links replaced, anon cannot execute; `media_usage` across posts, authors and courses; role sync from app_metadata.

Where it runs:
- **Docker running with a local Supabase stack:** against that stack, including the Storage and Auth HTTP tests.
- **Otherwise:** against an embedded Postgres 17 with a minimal Supabase shim (`tests/db/support/supabase-shim.sql`). In this mode the 3 HTTP tests are skipped, with the reason printed.
- **Never against the cloud project.** The suite inserts into `auth.users`, flips settings and publishes courses. Its rows are random-suffixed but not all cleaned up, so it stays on a disposable database (DECISIONS #28).
