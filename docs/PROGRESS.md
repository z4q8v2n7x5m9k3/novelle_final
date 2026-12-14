# Progress

Updated after every task. The newest entry is at the top.

## Handover readiness (2026-12-14)
- [x] Live accounts checked: only the owner admin; no leftover test accounts or e2e content
- [x] Vercel env vars reviewed with the owner; `NEXT_PUBLIC_SITE_URL` (www), `CRON_SECRET` added; unused `CONTACT_*` removed
- [x] Admin section switching no longer lags: functions pinned to `bom1` next to Supabase, pending spinner on the clicked sidebar link (DECISIONS #119)
- [ ] Owner steps still open: public sign-up off in Supabase, repo private

## Client content changes (2026-12-10 to 2026-12-12)
- [x] Second phone number, About founder cards, course list change (DECISIONS #113, #114, #115)
- [x] 12 Dec requests (DECISIONS #116): founders section off the homepage; About photo, tagline, story text and founder introductions; FAQ items no longer vanish when clicked; Instagram in navbar, mobile menu and footer
- [x] Design pass (DECISIONS #117): About vision, mission and core values, FAQ, footer with studio logo, frosted navbar, shutter loading screen, scroll and page-open motion, WhatsApp pulse, spaced second phone number
- [x] Enquiry forms hand over to WhatsApp instead of emailing (DECISIONS #118)
- [ ] "Advanced Aesthetic Techniques" is renamed and ready as a draft; publishing waits on the owner (16-course cap, C-11)

## Design polish and full verification (2026-12-10)
- [x] Test fix committed (`bfbee65`): image-picker specs select their own upload
- [x] Full gate on a clean tree: build, lint, typecheck, unit, e2e (port 3200), `test:db`; live data identical afterwards
- [x] Owner-requested design passes (DECISIONS #107, #108, #109): hero, nav bar, buttons in brand brown, courses page grouped by category, gallery image wall, contact and about on phones, original footer kept
- [x] Bugs fixed on the way: nav bar un-fixed by the page animation, hero pills overlapping, 375px overflow on About, blank tall sections, footer gutters
- [x] Three demo articles added to the blog (owner request)
- [ ] Owner steps still open: see `docs/FINAL_RUNBOOK.md` (repo private, sign-up off, Vercel preview build and env vars)

## QA fixes (2026-12-07)
- [x] New accounts get no role; a role-less user has no access anywhere (A-01, A-07; DECISIONS #100)
- [x] Two-step verification enforced by RLS on all 16 tables (A-05, A-10; DECISIONS #101)
- [x] Text typed during the first save is kept, posts and courses (B-02, C-09; DECISIONS #103)
- [x] Publish date kept, backdated, scheduled or now (B-11; DECISIONS #102)
- [x] One H1 per page; social share image on posts and courses (B-07, C-02, C-13; DECISIONS #104)
- [x] Low: testimonial photo, article author JSON-LD, breadcrumb ellipsis, 308 wording, contact map setting, /about description (DECISIONS #105)
- [x] New tests for B-08, B-10, C-03, C-07, S-01, A-03, A-04; live-data guard for D-06 (DECISIONS #106)
- [x] Migrations 20261207000100 and 20261207000200 applied to the cloud; security advisor: only the accepted Pro-only item
- [x] Final gate: `npm run verify` (351 unit; e2e 130 passed, 43 skipped, including `settings.spec.ts` and the visual snapshots, none updated) and `npm run test:db` (127 passed, 3 skipped). Live data identical after the run. An earlier run failed 3 tests: a real leftover of the lost-edits bug (Next reloading the page on `replaceState`, fixed) and a wrong label in a new test
- [ ] **Owner:** on 2026-12-07 Supabase still reported public sign-up as on, and GitHub reported the repository as public

## P6: Dependency security, performance, headers, cleanup, uptime/backups, launch readiness (2026-12-06)
- [x] STEP 1, dependencies (D-06): next/eslint-config-next 16.5.0, react/react-dom 19.2.9, cheerio removed, lighthouse 13 (dev); `npm audit --omit=dev` 0 vulnerabilities (was 1 critical, 3 high, 1 moderate), full `npm audit` 0; build, lint, tsc, 306 unit and the 36 visual snapshots pass unchanged (DECISIONS #94)
- [x] STEP 2, cleanup (D-04, D-06): 23 dead components, `ComingSoon`, unused browser Supabase client, `template.html` + 3 conversion scripts, 7 legacy `public/assets/js` files, 5 starter SVGs, the 6.8 MB mockup, old OG image, 5 unused logo/brand files and a duplicate photo removed; `public/` (tracked) 43.1 → 35.2 MB; `src` 2.0 → 1.6 MB; README rewritten; build, lint (0 warnings), tsc, unit and visual 36/36 unchanged (DECISIONS #95)
- [x] STEP 3, performance (D-03): Lighthouse 13 mobile, median of 3, in `docs/lighthouse/{before,after}`. LCP / page weight before → after: `/` 2.2 s, 34.3 MB → 1.4 s, 0.9 MB; `/courses` 1.8 s, 34.1 MB → 1.4 s, 0.8 MB; course 1.9 s, 22.4 MB → 1.4 s, 0.6 MB; article 1.7 s, 20.7 MB → 1.2 s, 0.5 MB. Performance 99/90/99/100 → 100 on all four; CLS 0; TBT ≤ 17 ms; A11y 96/96/97/96; BP 100; SEO 100. (P5's lower scores came from Lighthouse 12 and single runs, so they are not comparable.) Enquiry dropdown no longer shows a browser-cached course (DECISIONS #96)
- [x] Save safeguards: 15 s server deadline on Supabase calls, 20 s client deadline with **Try again**, edits kept; the original stall's cause is unknown (B-02, C-09; DECISIONS #97)
- [x] STEP 4, security (A-04, A-11): CSP, HSTS, nosniff, Referrer-Policy, Permissions-Policy, frame-ancestors; branded error pages; no secrets found in the branch (DECISIONS #98)
- [x] STEP 5, uptime and backups (D-05): `/api/cron/daily`, `vercel.json`, migration 1100 (applied to the cloud), weekly encrypted backup workflow (not yet run: needs the owner's secrets), `BACKUP_RESTORE.md` (DECISIONS #99)
- [x] STEP 6, docs (D-05): `SOW_COMPLIANCE.md`, `HANDOVER.md`, pre-launch checklist, admin guide with contents and screenshots
- [x] Final gate (D-06): `npm run verify` and `npm run test:db` pass: 323 unit, 112 DB (+3 skipped: need Docker), e2e 114 passed / 37 skipped. The first run had one failure, in the tests: the new security spec's sign-in used up the shared test admin's login limit; it now has its own account. Advisors: leaked-password protection (Pro only, accepted) and 2 INFO unused indexes
- [ ] **Owner / client:** the pre-launch checklist in FINAL_RUNBOOK.md

**Next:** P7.

## P5: Settings, SEO, structured data, enquiries (2026-12-06)
- [x] STEP 1, settings in the database: inventory of the legacy `/api/settings` + `content.json` editor logged (DECISIONS #82); 20 `site_settings` keys with one zod schema each; migration 1000 `save_settings` (one transaction, stale check, role check before RLS; applied to the cloud, versions aligned); `/admin/settings` (admin only: contact, structured hours, social, business info, homepage content) and `/admin/seo` (admins and content editors: sitewide defaults, six pages with counters, Google preview, OG image, index switch); APIs `requireRole` → zod → 400/403/409; every save revalidates the layout, sitemap and robots. `/api/settings`, `writeConfig` and `src/content.json` removed (seed data in `scripts/seed-data/`); no filesystem writes in `src` (S-01..S-03, A-07; DECISIONS #82–#85)
- [x] STEP 2, metadata: `metadataBase` from env; every public route has a unique title with the brand once, description, absolute canonical (no query, no trailing slash), robots, Open Graph (1200×630 image with alt, site_name, en_AE) and a summary_large_image card; branded default OG image `public/og/default.png`; favicons; 404 page in the site design with noindex and links to courses and blog; admin and preview stay noindex (S-03; DECISIONS #85, #86)
- [x] STEP 3, JSON-LD (schema-dts, unit tested): one `@graph` (EducationalOrganization + WebSite by `@id`); BlogPosting + BreadcrumbList; Course (provider `@id`, P4 offer/instance rules) + BreadcrumbList + FAQPage when FAQs exist; homepage FAQPage from the visible FAQs; LocalBusiness/address/hours only once the address is confirmed; no SearchAction, no review markup (S-06..S-11; DECISIONS #87)
- [x] STEP 4, sitemap/robots: real lastmod, drafts/future/noindex/admin excluded, revalidated on change; production robots allows crawling, disallows /admin and /api, links the sitemap; every non-production response is `Disallow: /` + `X-Robots-Tag: noindex` (S-04, S-05; DECISIONS #88)
- [x] STEP 5, enquiries: zod, honeypot + fill-time trap (fake success), 5/10 min per IP and 3/h per email, 16 KB cap, Resend with reply-to and the required subject, escaped HTML + text, 503/502 instead of success, WhatsApp/phone fallback; both forms share inline errors, loading state, focus management and double-submit lock; slug option values; `ENQUIRY_*` env, runbook §5 (interim sender, DNS) (D-02; DECISIONS #89, #90)
- [x] STEP 6, tests: 306 unit (15 files), 111 DB (+3 skipped), e2e 109 passed / 37 skipped (opt-in screenshot and capture specs) on a production build. Gate history: run 1 had 1 failure (an outdated course-preview test that counted the new site-wide JSON-LD; test scoped), runs 2 and 3 green (+18: SEO crawl of 11 routes, 404, sitemap exclusions, robots/X-Robots-Tag in production and preview, legacy URLs, settings API 401/403/400/409, editor blocked from Site Settings, phone/hours/LocalBusiness/page-title changes on the site, contact form success with course pre-selected and double-click, inline errors, honeypot, forced send failure, homepage form, 6th-submit 429, enquiry API). Lighthouse mobile reports (since replaced by P6's) (DECISIONS #91, #92)
- [x] Lighthouse mobile (production build): `/` SEO 100 · A11y 100 · BP 100 · Perf 62; course SEO 100 · A11y 97 · BP 100 · Perf 80; article SEO 100 · A11y 96 · BP 100 · Perf 87
- [x] Visual: all 36 snapshots pass unchanged (the footer contrast change is within the threshold)
- [x] Bugs fixed: empty title gave "Al Novelle | Al Novelle"; consent error hidden until other fields were valid; contradictory robots tags on 404s; footer and badge contrast; invalid `<dl>` on course pages (DECISIONS #92, #93)
- [x] Advisors: security only the leaked-password setting (FINAL_RUNBOOK §3a step 2); performance 2 INFO unused-index notes
- [x] Docs: `database.md` (migration 1000, `save_settings`, settings keys), DECISIONS #82–#93, FINAL_RUNBOOK §5 (Resend) and §5a (Rich Results, Search Console, sitemap), `ADMIN_GUIDE.md` (Site settings, SEO settings, Enquiries) with `docs/screenshots/admin-site-settings.png`, `admin-seo-settings.png`, `contact-form-errors.png`
- [ ] **Owner / client:** Resend key and domain verification (FINAL_RUNBOOK §5); confirm address, hours and map position, then switch on "Address … confirmed" (S-09); social profile links; Search Console and Rich Results check after launch (§5a)

**Next:** P6.

## P4: Courses (2026-12-06)
- [x] STEP 0: legacy single-asterisk italics render as `<em>`; `scripts/fix-legacy-italics.ts` updated only unedited seeded posts (B-13; DECISIONS #69)
- [x] STEP 1: 16 catalogue courses published in their old order; `advanced-facial-techniques` held as a draft for client confirmation (C-11, C-12; DECISIONS #68)
- [x] Migration 0900: `save_course` (course plus modules, FAQs, batches, trainers in one transaction, 409 on stale), `reorder_courses`, a reorder no longer bumps `updated_at`; applied to the cloud unchanged (C-02..C-11; DECISIONS #71)
- [x] Trainers admin: Trainers tab beside Authors, CRUD with photo, delete detaches from courses and lists them first (C-08; DECISIONS #78)
- [x] Course admin list: 16-course meter, search and filters, drag / keyboard / arrow reorder, publish and unpublish with the plain limit message, duplicate, delete (C-10, C-11; DECISIONS #71, #72)
- [x] Course editor: section nav, Basics, Hero (media picker), Key details, Overview (TinyMCE), Curriculum / Batches / FAQs repeaters with reorder and undo, past-batch flag, trainer picker with inline create, SEO panel with snippet, preview, 409 conflict dialog, unsaved-changes guard, local backup, Ctrl/Cmd+S (C-02..C-09, S-01, S-02)
- [x] API: `/api/admin/courses` (list, create, read, update, delete, duplicate, status, slug check, reorder) and `/api/admin/trainers`, all `requireRole` first, zod plus sanitiser, JSON only; public `/api/courses` (A-06, B-15, C-02..C-11)
- [x] Public `/courses/[slug]`: hero, key details, overview, curriculum accordion, upcoming batches, trainers, FAQs, related courses, CTA band; sticky aside card (desktop) and enquiry bar (mobile); metadata, canonical, OG; Course, BreadcrumbList and FAQPage JSON-LD; 308 for old slugs; 404 for drafts; draft-mode preview (C-01, C-09, S-01..S-05; DECISIONS #70, #75)
- [x] Wiring: `/courses`, homepage hero pills and course strip, contact and consultation forms (with `?course=` pre-selection) and the sitemap read from the database; `src/data/courses.ts` moved to `scripts/seed-data` (C-12, S-04; DECISIONS #74, #76, #77)
- [x] Tests: **229 unit** (+35: course schema, Dubai batch filtering, related courses, tabs, CTA labels, `?course` parsing, SEO, fees, JSON-LD); **104 DB** (+15: migration 0910 restore rule, `save_course` atomicity and conflicts, the cap, slug history, `reorder_courses`, anon cannot execute either); **e2e 92 passed per full run** (+25): 36 visual (3 new), 10 course API (403 for MFA-pending staff, 400/415/404, sanitising, 409 stale, slug clash, COURSE_LIMIT, duplicate, delete, reorder, trainers, public list), 11 course UI (full course built by a content editor, field errors, conflict dialog, draft 404 + preview, limit message, list reorder, trainer delete confirm, XSS, public template and JSON-LD, Enquire pre-selection, mobile sticky bar) plus the publish lifecycle, which runs with the cap full by swapping out the last real course and restoring it exactly (DECISIONS #79)
- [x] Course e2e runs in Playwright projects `course-api` → `course-ui` after the visual widths, as its own content editor (`courseEditor`), so it never shares the per-email login limit with the blog and auth suites; fixtures `e2e-<run>-…` cleaned per run and swept in global setup and teardown
- [x] Full e2e suite green twice in a row on a production build (`TEST_PORT=3200`: 92 passed, 36 skipped by design, lifecycle slot swap included; the cloud ends with the same 16 published courses, same order and timestamps); `npm run test:db` green (104); lint, typecheck and unit (229) green; `npm run verify` green before the swap work
- [x] Follow-up fixes: floating WhatsApp button no longer covers the desktop enquiry card (DECISIONS #80); duplicated brand removed from five page titles (#81). Re-checked on a production build: 91 passed (all but the lifecycle, which these changes don't touch), 36 visual unchanged; unit 229, lint and typecheck clean; localhost pages all 200 (unknown course 404) with no server errors
- [x] Bugs found while testing and fixed: fixed course UI scrolled with the page (moved outside `<main>`); no side gutters on mobile; Enquire scroll lost to the loading screen; the course meter was clipped by the dashboard's `.adm-meter` rule (renamed `adm-course-meter`)
- [x] Visual snapshots changed (all intentional, DECISIONS #74): `courses-{w375,w768}-darwin.png` (16 cards instead of 17). New: `course-facial-skin-care-treatments-{w375,w768,w1440}-darwin.png`. Home and the articles are unchanged
- [x] Advisors: security has only the leaked-password dashboard setting (FINAL_RUNBOOK §3a step 2); performance has 2 INFO unused-index notes on `courses`
- [x] Docs: `database.md` (0900), DECISIONS #68–78, FINAL_RUNBOOK §3 step 8, `ADMIN_GUIDE.md` (courses, trainers, public page) with `docs/screenshots/admin-course-list.png`, `admin-course-editor.png`, `course-page-desktop.png`, `course-page-mobile.png`
- [ ] **Owner / client:** confirm the 16 published courses (or which to swap for `advanced-facial-techniques`), real trainers, and course content (FINAL_RUNBOOK §3 step 8)

**Next:** P5, enquiries and email.

## Admin polish (2026-12-06)
- [x] Inter UI font, refined tokens (radii, layered shadows, spacing), grouped sidebar with icons, sticky translucent top bar with the section name (DECISIONS #66)
- [x] Layout fixes: dashboard cards no longer inset by the public `main > section` rule, the mobile drawer shadow no longer leaks while closed, responsive blog table with compact icon actions, nowrap table headers, centred content up to 1320 px, editor sidebar sticks below the top bar (DECISIONS #67)
- [x] Dashboard: stat cards with icons and a course-limit meter, quick-action tiles; slimmer two-step verification banner
- [x] Motion: page fade-up, stat stagger, dialog pop, toast slide-in, drawer easing, hover and press states; all off under `prefers-reduced-motion`
- [x] Checked at 1440, 1024 and 390 px; lint, tsc, unit and e2e/visual suites run

## P3: Blog CMS and media library (2026-12-06)
- [x] STEP 0: migration 0700 keeps `profiles.role` in step with `app_metadata.role` (A-01, A-07; DECISIONS #45)
- [x] Media library: `POST /api/admin/media` (magic bytes, 8 MB, sharp → WebP ≤ 2000 px, metadata stripped, 60 per 10 min), `/admin/media` with search, alt text, copy URL, in-use delete guard; `<MediaPicker>` and `<ImageField>` (M-01..M-05; DECISIONS #48–50)
- [x] Taxonomy: `/admin/authors`, `/admin/categories`, `/admin/tags` with post counts, inline create from the editor (B-11, B-12; DECISIONS #61)
- [x] Blog admin: list with search, filters, sort, row actions; editor with self-hosted TinyMCE (exact toolbar), links (new tab, nofollow, sponsored), images (library, alt required, alignment), YouTube/Vimeo embeds, author, categories, tags, featured image, SEO panel with snippet and counters, Dubai-time scheduling, preview (draft mode), 409 conflict dialog, unsaved-changes guard, local backup, Ctrl/Cmd+S (B-01..B-12, S-01, S-02; DECISIONS #51, #53, #54, #57)
- [x] Server: zod plus sanitiser on save and on render, `save_post` transaction (migration 0800), slug check, duplicate, delete, revalidation (B-01, B-02, B-15; DECISIONS #64)
- [x] Public blog from Supabase, design unchanged: `/blog`, `/blog/[slug]` (ISR 60 s, 308 for old slugs, 404 for drafts and future posts), metadata, JSON-LD, share buttons, home preview, sitemap (B-03..B-06, B-13, B-14, S-01..S-04, S-06, S-08; DECISIONS #52, #55, #56, #58, #60, #65)
- [x] Legacy removed: `src/lib/blog-store.ts`, `/api/blogs`, `/api/blogs/[id]`, `/api/admin/upload` (404 test) (DECISIONS #62)
- [x] Tests: **194 unit** (+40: Dubai↔UTC, SEO fallbacks, embeds, post states, `preparePost`, blank URL fields; plus media and sanitiser suites); **89 DB** (+13: `save_post`, `media_usage`, role sync); **e2e 67 run** per full pass: 33 visual, 3 smoke, 14 auth (incl. the new legacy-404 test), 8 blog API (401 via auth suite, 403, 400 field errors, 409 stale/slug/in use, WebP upload), 9 blog flow (full TinyMCE post, draft 404 + preview, publish to /blog and home, detail-page structure, 308, unpublish, delete, schedule now+90 s, XSS through API and straight into the DB, conflict dialog, unsaved warning); 2 opt-in screenshot tests
- [x] Blog e2e runs in its own `blog-cms` Playwright project after the visual widths; fixtures `e2e-…` cleaned per run and swept in global setup and teardown (DECISIONS #63)
- [x] Full e2e suite green twice in a row on a production build (`TEST_PORT=3200`: 67 passed, 35 skipped by design, both runs); `npm run test:db` green; lint and typecheck clean
- [x] Bugs found by the new e2e and fixed: blank Canonical URL blocked every save from the editor; "Post created." toast showed twice; scheduled posts lagged minutes in production because of two stacked caches (DECISIONS #64, #65)
- [x] Visual snapshots changed (12 of 33, all intentional, DECISIONS #59), the 4 article pages × 3 widths:
  - `blog-rise-of-medical-aesthetics-uae-opportunities-{w375,w768,w1440}-darwin.png`
  - `blog-skin-science-foundations-for-aesthetic-practice-{w375,w768,w1440}-darwin.png`
  - `blog-understanding-laser-hair-removal-safety-skin-types-{w375,w768,w1440}-darwin.png`
  - `blog-why-structured-training-opens-doors-globally-{w375,w768,w1440}-darwin.png`
  - Why: bold text now renders, and the share row has Copy link, WhatsApp, Facebook, X and LinkedIn. `/blog`, home and the other pages are unchanged.
- [x] Advisors: security has no database findings; the one warning (leaked-password protection) is a dashboard setting, now FINAL_RUNBOOK §3a step 2. Performance: 4 INFO "unused index" notes (DECISIONS #27)
- [x] Docs: `database.md` (0700, 0800, functions, triggers, storage, scheduling), DECISIONS #48–65, FINAL_RUNBOOK §1 (TinyMCE copy) and §3a, `ADMIN_GUIDE.md` (blog, SEO, taxonomy, media) with `docs/screenshots/admin-blog-list.png`, `admin-post-editor.png`, `admin-seo-panel.png`, `admin-media-library.png`
- [ ] **Owner:** turn on "Prevent use of leaked passwords" (FINAL_RUNBOOK §3a step 2), plus the still-open §3a items from P2

**Next:** P4, courses.

## P2: Cloud, auth, roles, MFA, admin shell (2026-12-06)
- [x] Cloud project `al-novelle` (ref `apabrtqzwtwzkdttqaiq`, `ap-south-1`); migrations 0100–0600 applied unchanged via MCP, versions aligned (DECISIONS #24, #25)
- [x] Advisors: security 12 → 0 (migration 0400, private helper schema); performance: only INFO unused-index notes (DECISIONS #26, #27)
- [x] Cloud seeded (`db:seed:sql`, md5 parity with the repo); types regenerated, no schema drift (DECISIONS #29, #30)
- [x] Auth config in `supabase/config.jsonc` + branded invite/recovery templates; hosted dashboard steps in FINAL_RUNBOOK §3a (A-01, A-03, A-05)
- [x] Passcode system removed: page, `/api/admin/auth`, `admin-auth.ts`; repo grep test (A-09). Legacy `/api/blogs`, `/api/settings`, `/api/admin/upload` guarded with `requireRole` (DECISIONS #35)
- [x] `@supabase/ssr` httpOnly cookies, session refresh in `src/proxy.ts`, `next` validation (A-04, A-06; DECISIONS #32, #39)
- [x] `src/lib/auth`: `getSession`, `getCurrentProfile`, `requireRole` (401/403, aal2), `requireAdminPage`; `forbidden()` 403 page (A-05, A-06, A-07; DECISIONS #31)
- [x] Pages: login, forgot-password, reset-password, mfa, auth/confirm, account (name, password with re-auth, TOTP enrol/list/remove), users (admin only), logout (A-02, A-03, A-05, A-07; DECISIONS #36, #37)
- [x] Rate limiting: migration 0500/0510, `hit_rate_limit`; login 5/15 min per IP and email, reset 3/hour (A-08; DECISIONS #33, #34)
- [x] `npm run admin:create` (idempotent, invite or reset email, no passwords printed) (A-01)
- [x] Admin shell: sidebar, top bar, mobile drawer, 13 UI primitives, dashboard, "Coming in this build" placeholders; old admin removed; noindex
- [x] Tests: 136 unit (incl. `requireRole`, `next` validation, password rules, limiter policy, admin args, passcode grep); 76 DB (+ rate limiter, profile self-service); 18 auth e2e (incl. 10 account-based); 33 visual snapshots unchanged
- [x] `npm run verify` green, e2e run twice, `npm run test:db` green
- [x] Docs: `database.md`, DECISIONS #24–47, FINAL_RUNBOOK §3, §3a, §4, `docs/ADMIN_GUIDE.md`, `docs/screenshots/admin-login.png`
- [x] Service-role key added by the owner; temporary owner admin created with `admin:create` (DECISIONS #44)
- [x] Account-based auth e2e green on two consecutive full runs (10 scenarios); fixes found by it: explicit profile role on user creation, per-user two-step status, desktop menu button (DECISIONS #45–47)
- [x] Screenshots: `docs/screenshots/admin-login.png`, `admin-dashboard.png`, `admin-users.png` (real accounts masked)
- [ ] **Owner:** accept the invite email and set a password; turn on two-step verification; apply the §3a dashboard auth settings (Site URL, redirect URLs, SMTP, templates)

**Next:** P3, blog CMS.

## P1: Data layer (2026-12-06)
- [x] Supabase CLI and `supabase init`; local config: sign-ups off, TOTP on, 8 MiB storage (A-01, A-05)
- [x] No Docker found, so embedded Postgres 17 plus a Supabase shim is used for DB tests (DECISIONS #16)
- [x] Schema migration: 16 tables, slug domain, role helpers, profile trigger, last-admin guard, course cap with advisory lock, slug history and redirect lookup (A-01, B-04, B-05, B-11, B-12, B-14, C-02..C-07, C-10, C-11, M-04)
- [x] RLS: all 16 tables enabled and forced, 36 policies, anon has no writes (A-07, A-10)
- [x] Storage: `media` bucket, public, WebP only, 8 MB, no client write policies (M-01, M-02)
- [x] Typed access layer: generated types, server/browser/anon/admin clients, zod schemas, cached public reads (A-11, B-13, C-12, S-01)
- [x] `src/lib/sanitize.ts` with 37 unit tests (B-08, B-09, B-10, B-15)
- [x] Seed (`npm run db:seed`): 4 posts, 17 courses as drafts, 2 trainers, 9 settings; idempotent (B-13, C-12)
- [x] DB tests (`npm run test:db`): 67 pass, 3 HTTP-only tests skipped in embedded mode
- [x] Docs: `docs/database.md`, FINAL_RUNBOOK sections 2–3, DECISIONS #13–23
- [x] `npm run verify` and `npm run test:db` pass

**Next:** P2, auth, roles, MFA and route protection. Needs the 3 staff emails; a Supabase project is needed for the live auth tests.

## P0: Spec, rules, harness, baseline (2026-12-06)
- [x] Repo reconnaissance (branch audit, routes, runtime filesystem writes, hardcoded secrets, build/lint/typecheck/audit)
- [x] Created branch `feature/sow-build` from `main` (e5df8d1)
- [x] `docs/PROJECT_RULES.md` project rules
- [x] `docs/SOW_SPEC.md` (61 requirements), `docs/DECISIONS.md`, `docs/FINAL_RUNBOOK.md` skeleton
- [x] `docs/PLAN.md`
- [x] Vitest and Playwright harness, smoke tests, `npm run verify`
- [x] Visual baseline captured and committed (33 snapshots, 11 routes × 3 widths, stable across 4 runs)
- [x] `.env.example`
- [x] `npm run verify` passes (with `TEST_PORT=3100` locally)

**Next:** P1, database + RLS + storage + seed. Needs a Supabase project (see PLAN.md open inputs).
