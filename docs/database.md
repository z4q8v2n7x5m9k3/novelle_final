# Database

Supabase Postgres 17. Source of truth: `supabase/migrations/`.

| Migration | Contents |
|---|---|
| `20261206000100_schema.sql` | Tables, `slug` domain, role helpers, triggers, redirect lookup |
| `20261206000200_rls.sql` | Grants and row-level security policies |
| `20261206000300_storage.sql` | `media` storage bucket |

Every migration is re-runnable (`IF NOT EXISTS`, `OR REPLACE`, `DROP … IF EXISTS`), and this is tested.

Generated types live in `src/types/database.ts`. Validation schemas live in `src/lib/validation/`. Public reads go through `src/lib/data/public.ts`.

## Entity overview

```
auth.users ──1:1──> profiles (role: admin | content_editor)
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
| full_name | text | From `raw_user_meta_data.full_name` |
| role | text NOT NULL | `admin` \| `content_editor`, default `content_editor` |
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
| seo_title (≤200), seo_description (≤400), canonical_url (http/https), og_image_url | text | S-01, S-02 |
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
id, storage_path (unique), public_url, width, height, bytes, alt, uploaded_by (FK profiles ON DELETE SET NULL), created_at.

### slug_history
id, entity_type (`post` \| `course`), old_slug, entity_id, created_at. UNIQUE (entity_type, old_slug).

### site_settings
key (PK, dotted lowercase), value (jsonb), updated_by, updated_at.

Seeded keys and their value shapes are defined in `src/lib/validation/settings.ts`:
- `brand.name`
- `contact.phone`, `contact.whatsapp`, `contact.email`, `contact.address`
- `social.links`
- `business.info` (LocalBusiness data. `addressConfirmed: false` until the client confirms the address)
- `seo.default_title`, `seo.default_description`

## Scheduling model (B-05)
A post or course is **scheduled** when `status = 'published'` and `published_at > now()`.

Public visibility is `status = 'published' AND published_at <= now()`. That condition is enforced in RLS and repeated in `src/lib/data/public.ts`.

No cron job or redeploy is needed. Public reads are cached for at most 300 s, so a scheduled post appears within 5 minutes of its time.

Courses are publicly visible when `status = 'published'`, as the spec requires. Publishing without a date stamps `published_at = now()`.

## Functions
| Function | Security | Purpose |
|---|---|---|
| `current_user_role()` | DEFINER, STABLE | Role of `auth.uid()`; null for anon |
| `is_staff()`, `is_admin()` | DEFINER, STABLE | Policy helpers (avoid recursion through `profiles`' RLS) |
| `post_is_live(uuid)`, `course_is_live(uuid)` | DEFINER, STABLE | Child-row visibility in policies |
| `resolve_slug_redirect(entity_type, slug)` | DEFINER, STABLE | Public 301 lookup. Returns the current slug only if the target is live; never errors on bad input |

## Triggers
| Trigger | Table | Behaviour |
|---|---|---|
| `on_auth_user_created` | auth.users | Creates the profile. Role comes from app_metadata only |
| `profiles_protect_last_admin` | profiles | Blocks demoting or deleting the last admin, including through a cascade from `auth.users` (`LAST_ADMIN`) |
| `courses_publish_limit` | courses | Rejects a change that would make more than 16 courses published (`COURSE_LIMIT: maximum 16 published courses`). Serialised by `pg_advisory_xact_lock`; applies to every role, including service role and owner |
| `*_default_published_at` | posts, courses | Publishing without a date sets `published_at = now()` |
| `*_slug_history` | posts, courses | On a slug change, records the old slug. Removes any history row equal to the new slug, so redirects can't loop or shadow a live page. Chains collapse because history maps old slug to entity |
| `*_clear_slug_history` | posts, courses | Deleting an entity removes its redirects (B-03: the URL returns 404) |
| `*_set_updated_at` | 11 tables | `updated_at = now()` |
| `*_set_audit_fields` | posts, courses | `created_by` / `updated_by` from the JWT |
| `site_settings_set_updated_by` | site_settings | `updated_by` from the JWT |

## Grants and RLS
- Default privileges are revoked from `anon` and `authenticated`, then granted back table by table.
- RLS is **enabled and forced on all 16 tables**, with **36 policies**.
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
| slug_history | — (use `resolve_slug_redirect()`) | S (writes only via trigger) | SIUD |
| site_settings | S | S, U where `key LIKE 'seo.%'` | SIUD |
| profiles | — | S own row | SIUD (last-admin guard applies) |

Anon holds no INSERT, UPDATE, DELETE or TRUNCATE privilege on any table, and the tests check this.

## Storage
The bucket `media` is public-read, has an 8 MB limit, and accepts `image/webp` only.

There are **no** insert, update or delete policies on `storage.objects` for anon or authenticated. Uploads go only through the server route (P3), which converts images to WebP with sharp and writes with the service role (DECISIONS #15).

## Tests
`npm run test:db` runs `tests/db/`:
- the RLS matrix for every table, role and operation;
- scheduled visibility;
- the course cap, including two concurrency tests;
- slug history;
- last-admin protection;
- role escalation;
- storage;
- seed idempotency.

Where it runs:
- **Docker running with a local Supabase stack:** against that stack, including the Storage and Auth HTTP tests.
- **Otherwise:** against an embedded Postgres 17 with a minimal Supabase shim (`tests/db/support/supabase-shim.sql`). In this mode the 3 HTTP tests are skipped, with the reason printed.
