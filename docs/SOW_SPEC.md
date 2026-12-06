# Al Novelle Academy: SOW specification (the contract)

Every later prompt cites these IDs. A requirement is done only when **all** of its acceptance criteria pass. Each criterion is written so it can be checked pass/fail, by an automated test where possible and by a named manual check otherwise.

**Conventions**
- "Public" means an anonymous visitor (no session).
- "Live" means `status = 'published'` and `publish_at <= now()`.
- "Admin" means any signed-in user with role `admin` or `content_editor`, unless a requirement says `admin` only.
- Paths are relative to the site root.

---

## B: Blog CMS

### B-01: Create article
An admin can create a new article from `/admin/blog/new`.
- [ ] Submitting a valid form inserts one row in `posts` and redirects to that article's edit screen with a success message.
- [ ] Submitting with an empty title or an empty body is rejected server-side with a field-level error, and no row is created.

### B-02: Edit article
An admin can edit any field of an existing article.
- [ ] Saved changes persist after a reload of the edit screen.
- [ ] `updated_at` changes on every save.

### B-03: Delete article with confirmation
- [ ] Clicking Delete opens a confirmation step. Cancelling leaves the row unchanged.
- [ ] Confirming removes the article. Its public URL then returns 404, and it disappears from `/blog` and `/sitemap.xml`.

### B-04: Draft status
- [ ] An article saved as Draft is never visible publicly: `/blog/[slug]` returns 404, and it is absent from `/blog`, the homepage blog preview and `/sitemap.xml`.
- [ ] A draft is visible and editable in the admin list, marked "Draft".

### B-05: Scheduled publishing
An article can be given a future publish date.
- [ ] Before `publish_at`, the article behaves as a draft publicly (see B-04 criteria) and is shown as "Scheduled" with its date in the admin.
- [ ] After `publish_at` passes, the article becomes public **with no redeploy and no admin action**: `/blog/[slug]` returns 200, and the article appears in `/blog` and `/sitemap.xml` within 5 minutes.

### B-06: Publish and unpublish
- [ ] Publish makes a non-scheduled article live immediately: the public URL returns 200 on the next request.
- [ ] Unpublish returns a live article to draft: the public URL returns 404 on the next request.

### B-07: Classic editor (TinyMCE, self-hosted)
- [ ] TinyMCE is installed from npm and served from this site's own origin, with `license_key: 'gpl'`. The browser makes no requests to `*.tiny.cloud`, and no Tiny Cloud API key exists anywhere in the repo.
- [ ] The toolbar offers H1–H4, paragraph, bold, italic, underline, ordered list, unordered list, blockquote, link, source/HTML view, video embed and image.

### B-08: Links in the editor
- [ ] A link can be inserted and later edited (URL, text and options).
- [ ] Per link, the editor can toggle "open in new tab" (`target="_blank"` with `rel="noopener noreferrer"`), `rel="nofollow"` and `rel="sponsored"`, and the chosen attributes survive save and render.

### B-09: Video embeds (YouTube and Vimeo only)
- [ ] A YouTube or Vimeo URL inserted through the editor renders as a responsive embedded player on the public page.
- [ ] Any other iframe source is removed on save and on render (covered by B-15).

### B-10: Inline images
- [ ] Inline images are uploaded through the media pipeline (M-01 to M-04). The editor never stores base64 or external image URLs.
- [ ] Alt text is required: saving an article that contains an image without alt text is rejected with a clear message.
- [ ] Left, centre and right alignment can be set per image and is preserved on the public page.

### B-11: Article fields
- [ ] The editor exposes title, slug, excerpt, featured image with alt text (alt required when an image is set), author, multiple categories, multiple tags and publish date, and all of them persist.
- [ ] Categories and tags are many-to-many: one article can have several of each, and they display on the public article.

### B-12: Slugs
- [ ] The slug is auto-generated from the title (lowercase, a–z, 0–9, hyphens) and can be edited.
- [ ] Slugs are unique. Saving a duplicate slug is rejected with a field error. Invalid characters are rejected or normalised.

### B-13: Public blog reads from the database, design unchanged
- [ ] `/blog` and `/blog/[slug]` render live articles from Supabase. There are no reads of `data/blogs.json` at runtime.
- [ ] Both pages match the visual baseline (D-01 tolerance) for the seeded articles.
- [ ] All 4 existing slugs from `data/blogs.json` keep returning 200 after migration.

### B-14: Slug change redirects
- [ ] When the slug of a live article changes, the old URL returns a 301 redirect to the new URL.
- [ ] Redirect chains collapse: A→B followed by B→C makes both A and B redirect straight to C.

### B-15: HTML sanitisation
- [ ] Article HTML is sanitised server-side with an allowlist before it is stored **and** again before it is rendered.
- [ ] `<script>`, inline event handlers (`on*=`), `javascript:` URLs and `<style>` are stripped. A unit test with known XSS payloads passes.
- [ ] `<iframe>` survives only when `src` is `https://www.youtube.com/embed/…`, `https://www.youtube-nocookie.com/embed/…` or `https://player.vimeo.com/video/…`.

---

## C: Courses

### C-01: Course template
- [ ] One reusable route `/courses/[slug]` renders any live course using the site's existing tokens, fonts and components.
- [ ] It renders without horizontal overflow at 375px, 768px and 1440px.
- [ ] An unknown slug, or a draft course's slug, returns 404.

### C-02: Course core fields
- [ ] Title (rendered as the page's only H1), slug, tagline, hero/banner image with alt text, and rich-text overview (sanitised per B-15) are editable and render on the course page.
- [ ] Course slugs follow the B-12 rules (auto, editable, unique, validated).

### C-03: Course details
- [ ] Duration, eligibility, certification/credential and fees are editable and render on the course page. An empty field hides its block instead of showing a blank.

### C-04: Batch schedules
- [ ] A course can hold zero or more batch schedules (start date plus a label/notes), and they can be added and removed.
- [ ] They render in date order. Past batches are hidden publicly.

### C-05: Trainer
- [ ] Trainer photo (via the media pipeline, alt required), name and bio are editable and render on the course page. The block is hidden when no trainer is set.

### C-06: Curriculum modules
- [ ] Modules (title plus description) can be added, removed and reordered in the admin.
- [ ] The public order matches the saved order.

### C-07: Course FAQs
- [ ] FAQs (question plus answer) can be added, removed and reordered, and the public order matches the saved order.
- [ ] A course with zero FAQs renders no FAQ block and no FAQPage JSON-LD (see S-10).

### C-08: Enquiry call to action
- [ ] The course page CTA opens the existing enquiry flow (BookConsultation / `/contact`) with this course already selected in the course field.
- [ ] A submitted enquiry includes the course title in the email (see D-02).

### C-09: Course lifecycle in the admin
- [ ] An admin can create, edit, save as draft, publish, unpublish and delete (with confirmation) a course. Each action is reflected publicly on the next request.

### C-10: Course ordering
- [ ] Courses can be reordered in the admin, and `/courses` shows live courses in that saved order.

### C-11: Published course cap (16)
- [ ] The database rejects publishing a 17th course: a constraint or trigger raises an error even when the API is bypassed. Covered by a test against the database.
- [ ] The admin shows "N / 16 published" and disables or explains Publish when the cap is reached.

### C-12: Public course listing
- [ ] `/courses` lists live courses from the database in the current design (visual parity with the baseline for the seeded courses).
- [ ] Drafts never appear on `/courses`, the homepage course strip or `/sitemap.xml`.

### C-13: Per-course SEO
- [ ] Each course has its own SEO fields and social image, as defined in S-01 and S-02.

---

## S: SEO

### S-01: SEO title and description editing
- [ ] Every article and course has an SEO title and an SEO description, with live character counters.
- [ ] The counters show the recommended ranges (title 50–60, description 120–160) and change colour outside them. Saving is still allowed.
- [ ] When left blank, they fall back to the title and the excerpt/tagline.

### S-02: Per-item indexing controls
- [ ] Each article and course has an editable slug, a canonical URL (defaults to its own absolute URL), index/noindex and follow/nofollow, and those values appear in the rendered `<link rel="canonical">` and `<meta name="robots">`.
- [ ] The featured or hero image has alt text, which is enforced as required.

### S-03: Metadata for existing pages
- [ ] Every public route (`/`, `/about`, `/courses`, `/gallery`, `/contact`, `/blog`, `/sitemap`, each article, each course) outputs a unique `<title>`, a meta description, `og:title`, `og:description`, `og:image`, `og:url`, `twitter:card` and a canonical link.

### S-04: Dynamic sitemap.xml
- [ ] `/sitemap.xml` lists the static pages, live articles and live courses, each with `lastmod` taken from `updated_at`.
- [ ] It excludes drafts, scheduled-but-not-live items and noindex items.
- [ ] It updates without a redeploy (same time window as B-05).

### S-05: robots.txt
- [ ] `/robots.txt` disallows `/admin` and `/api` and contains `Sitemap: <NEXT_PUBLIC_SITE_URL>/sitemap.xml`.

### S-06: Article JSON-LD
- [ ] Each article page includes `BlogPosting` JSON-LD with headline, image, datePublished, dateModified, author and publisher.

### S-07: Course JSON-LD
- [ ] Each course page includes `Course` JSON-LD with name, description and provider (the Organization).

### S-08: Breadcrumbs JSON-LD
- [ ] Article and course pages include `BreadcrumbList` JSON-LD (Home → Blog/Courses → item).

### S-09: Sitewide JSON-LD
- [ ] Every page includes `Organization` and `WebSite` JSON-LD.
- [ ] The site includes `EducationalOrganization` (LocalBusiness-compatible) JSON-LD using the **client-confirmed** address. Until the address is confirmed, this block is omitted rather than guessed.

### S-10: FAQPage only where real FAQs exist
- [ ] `FAQPage` JSON-LD appears only on pages that visibly render FAQs, and its questions match the visible ones.

### S-11: No fake ratings, valid markup
- [ ] No `AggregateRating` or `Review` markup appears anywhere.
- [ ] All JSON-LD parses as JSON and passes schema.org validation (validator check recorded in P7) with zero errors.

---

## M: Media

### M-01: Server-only upload route
- [ ] Uploads go only through an authenticated server route (`/api/admin/media`). There are no client-to-storage writes, and the anon key cannot write to the `media` bucket (storage RLS).
- [ ] Unauthenticated requests get 401.

### M-02: Type and size limits
- [ ] jpg, jpeg, png and webp up to 8 MB are accepted.
- [ ] Any other type, or a file over 8 MB, is rejected with a clear message that names the allowed types or the size limit.

### M-03: Magic-byte verification
- [ ] A file whose bytes don't match an allowed image signature is rejected, whatever its extension or `Content-Type` says. Covered by a unit test with a renamed non-image file.

### M-04: WebP conversion
- [ ] Every stored image is converted with `sharp` to WebP, at most 2000px wide (no upscaling), with EXIF/GPS metadata stripped. A test checks the output format, width and absence of metadata.
- [ ] The result is stored in the Supabase Storage bucket `media`, and its public URL and alt text are recorded in a `media` table.

### M-05: Images render with next/image
- [ ] Images from the CMS (featured, inline-as-component where feasible, course hero, trainer) render with `next/image`, and the Supabase host is configured in `images.remotePatterns`.

---

## A: Security and access

### A-01: Admin accounts and roles
- [ ] Exactly three named individual accounts exist in Supabase Auth, each with a role of `admin` or `content_editor` stored in a `profiles` table.
- [ ] Public sign-up is disabled, and the sign-up endpoint rejects new users.

### A-02: Login and logout
- [ ] `/admin/login` signs in with email and password and lands on `/admin`.
- [ ] Logout ends the session; afterwards, `/admin` redirects to the login page.

### A-03: Password reset
- [ ] "Forgot password" sends a reset email through Supabase.
- [ ] The reset link lets the user set a new password, after which the old password no longer works.

### A-04: Sessions
- [ ] Sessions use httpOnly, Secure (in production) and SameSite cookies through `@supabase/ssr`. No auth token is readable from `document.cookie` or `localStorage`.
- [ ] Sessions refresh automatically, so an active user is not logged out at access-token expiry.

### A-05: TOTP MFA
- [ ] A user can enrol a TOTP factor (QR code), verify it and remove it.
- [ ] A user with an enrolled factor can't reach any `/admin` page or `/api/admin` route until they have completed the TOTP challenge for that session (`aal2`).

### A-06: Route protection
- [ ] Every `/admin/*` page redirects to `/admin/login` when the visitor is unauthenticated.
- [ ] Every `/api/admin/*` route returns 401 when unauthenticated and 403 when the role isn't sufficient. An automated test enumerates the routes.

### A-07: Role separation
- [ ] A `content_editor` can manage articles, courses and media but cannot view or change users or roles (403 on the API, and the UI is hidden).

### A-08: Login rate limiting
- [ ] Repeated failed logins from one IP or email are throttled after at most 5 attempts in 15 minutes with a clear message. Covered by a test with a mocked limiter store.

### A-09: Legacy passcode removed
- [ ] No reference remains to `ADMIN_PASSCODE`, `x-admin-passcode`, `novelle2026` or `novelle_admin_passcode` (`grep` returns nothing), and the old `/api/admin/auth` passcode route is deleted.

### A-10: Row-level security
- [ ] RLS is enabled on every table in the `public` schema. A test or SQL check lists any table without it and expects none.
- [ ] Anon can `SELECT` only live rows, and no table grants anon `INSERT`, `UPDATE` or `DELETE`.

### A-11: Secrets hygiene
- [ ] The service-role key is used only in modules that import `'server-only'`. A build or test check fails if it appears in a client bundle.
- [ ] No secret is hardcoded in the repo.

---

## D: Integration and delivery

### D-01: Visual parity with the baseline
- [ ] Every page in `tests/visual/baseline.spec.ts` matches the committed baseline at 375px, 768px and 1440px within `maxDiffPixelRatio: 0.01`. Any intentional difference is documented in `docs/DECISIONS.md` with the updated snapshot.

### D-02: Enquiry form hardening
- [ ] Inputs are validated server-side (required fields, email format, length limits), and invalid input returns 400 with field errors.
- [ ] A filled honeypot field makes the server silently discard the submission.
- [ ] Submissions are rate-limited per IP.
- [ ] Email is sent through Resend to `ENQUIRY_TO_EMAIL`.
- [ ] The UI never shows success when sending fails or the API key is missing: the API returns a non-2xx status and the UI shows an error.

### D-03: Lighthouse targets
- [ ] On the homepage, one course page and one article page (production build), Lighthouse mobile scores are Performance ≥ 85, Accessibility ≥ 95, SEO = 100 and Best Practices ≥ 95. Reports are saved under `docs/lighthouse/`.

### D-04: Zero runtime filesystem writes
- [ ] No `fs.write*`, `fs.mkdir*` or similar call exists in `src/` (`grep` check), and `data/blogs.json` and `src/content.json` are no longer written at runtime.

### D-05: Handover documents
- [ ] `docs/ADMIN_GUIDE.md` (plain English, for the client), `docs/FINAL_RUNBOOK.md` (numbered, copy-pasteable owner steps) and `docs/HANDOVER.md` (architecture, environments, how to run and test) exist and are complete.

### D-06: Quality gate
- [ ] `npm run verify` (build, lint, typecheck, unit tests, e2e) passes on the final commit.
- [ ] `npm audit --omit=dev` shows no critical or high vulnerabilities, or each remaining one is justified in `docs/DECISIONS.md`.
