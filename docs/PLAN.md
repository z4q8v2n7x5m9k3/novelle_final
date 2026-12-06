# Delivery plan: requirement → prompt

| Prompt | Scope |
|---|---|
| **P0** | Spec, rules, test harness, visual baseline (no features) |
| **P1** | Database schema, RLS, storage bucket, seed (existing 4 articles plus current courses) |
| **P2** | Supabase Auth, roles, MFA, route protection, legacy passcode removal |
| **P3** | Media pipeline and blog CMS (admin and public) |
| **P4** | Courses: public template, listing, course admin |
| **P5** | SEO (metadata, sitemap, robots, JSON-LD) and enquiry hardening |
| **P6** | Cleanup, performance, Next.js security upgrade, handover docs |
| **P7** | Independent verification of every requirement against the acceptance criteria |

## Requirement map

P7 re-verifies **every** ID below. The "Verified by" column names the main test type.

| ID | Requirement | Delivered in | Verified by |
|---|---|---|---|
| B-01 | Create article | P3 | e2e |
| B-02 | Edit article | P3 | e2e |
| B-03 | Delete with confirmation | P3 | e2e |
| B-04 | Draft status | P1 (RLS) + P3 | e2e + DB test |
| B-05 | Scheduled publishing | P1 (RLS `publish_at`) + P3 | unit (clock) + e2e |
| B-06 | Publish and unpublish | P3 | e2e |
| B-07 | Self-hosted TinyMCE | P3 | e2e (network assertion) |
| B-08 | Link options | P3 | unit (sanitiser) + e2e |
| B-09 | YouTube/Vimeo embeds | P3 | unit + e2e |
| B-10 | Inline images with alt and alignment | P3 | unit + e2e |
| B-11 | Article fields, categories, tags | P1 (schema) + P3 | e2e |
| B-12 | Slugs | P3 | unit |
| B-13 | Public blog from the DB, design unchanged | P1 (seed) + P3 | visual + e2e |
| B-14 | Slug change 301 | P1 (`slug_redirects`) + P3 | e2e |
| B-15 | HTML sanitisation | P3 | unit (XSS corpus) |
| C-01 | `/courses/[slug]` template | P4 | e2e + visual |
| C-02 | Core fields | P1 + P4 | e2e |
| C-03 | Course details | P4 | e2e |
| C-04 | Batch schedules | P1 + P4 | unit + e2e |
| C-05 | Trainer | P4 | e2e |
| C-06 | Curriculum modules (reorder) | P1 + P4 | e2e |
| C-07 | Course FAQs (reorder) | P1 + P4 | e2e |
| C-08 | Enquiry CTA with course pre-selected | P4 | e2e |
| C-09 | Course lifecycle | P4 | e2e |
| C-10 | Course ordering | P1 (`sort_order`) + P4 | e2e |
| C-11 | Published cap of 16 | P1 (trigger) + P4 (UI) | DB test + e2e |
| C-12 | Public course listing | P1 (seed) + P4 | visual + e2e |
| C-13 | Per-course SEO | P4 + P5 | e2e |
| S-01 | SEO title and description with counters | P3 (articles), P4 (courses) | unit + e2e |
| S-02 | Canonical, robots, alt per item | P3/P4 (fields) + P5 (render) | e2e |
| S-03 | Metadata on every page | P5 | e2e (per-route assertion) |
| S-04 | Dynamic sitemap.xml | P5 | e2e |
| S-05 | robots.txt | P5 | e2e |
| S-06 | BlogPosting JSON-LD | P5 | unit + e2e |
| S-07 | Course JSON-LD | P5 | unit + e2e |
| S-08 | BreadcrumbList JSON-LD | P5 | unit |
| S-09 | Organization, WebSite and EducationalOrganization JSON-LD | P5 | unit |
| S-10 | FAQPage only where real FAQs exist | P5 | e2e |
| S-11 | No fake ratings, valid JSON-LD | P5 | unit + P7 validator |
| M-01 | Server-only upload route | P1 (bucket policy) + P3 | e2e + DB test |
| M-02 | Type and size limits | P3 | unit |
| M-03 | Magic-byte check | P3 | unit |
| M-04 | WebP via sharp, metadata stripped | P1 (`media` table) + P3 | unit |
| M-05 | next/image | P3/P4 | code check + visual |
| A-01 | Three accounts, roles, sign-up disabled | P1 (`profiles`) + P2 | runbook + e2e |
| A-02 | Login and logout | P2 | e2e |
| A-03 | Password reset | P2 | e2e (mocked email) |
| A-04 | Cookie sessions and refresh | P2 | e2e |
| A-05 | TOTP MFA | P2 | e2e (generated TOTP) |
| A-06 | Route protection 401/403 | P2 | e2e (route enumeration) |
| A-07 | Role separation | P2 | e2e |
| A-08 | Login rate limiting | P2 | unit |
| A-09 | Legacy passcode removed | P2 | grep check |
| A-10 | RLS everywhere, anon reads live rows only | P1 | DB test |
| A-11 | Secrets hygiene | P1 (`server-only` client) + P6 | build check |
| D-01 | Visual parity | P0 (baseline) → re-checked every prompt | visual |
| D-02 | Enquiry hardening | P5 | unit + e2e |
| D-03 | Lighthouse targets | P6 | Lighthouse CLI |
| D-04 | Zero runtime filesystem writes | P3 (blog, media) + P6 (settings, cleanup) | grep check |
| D-05 | Handover docs | P6 | review |
| D-06 | Quality gate and audit | P6 + P7 | `npm run verify` + audit |

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Pages are animation-heavy (loading screen, FadeIn, rotating Founders/Testimonials, custom cursor) | Flaky visual diffs | Reduced motion, disabled animations, scroll-to-reveal and masks in the baseline spec (DECISIONS #5) |
| The Next 16.2.4 → 16.5.0 security upgrade (critical advisory) | Could shift rendering or break the baseline | Do it in P6 as its own commit, then re-run the visual suite |
| "This is NOT the Next.js you know" (AGENTS.md) | APIs differ from training data | Read `node_modules/next/dist/docs/` before using any Next API in each prompt |
| The TinyMCE toolbar and the sanitiser allowlist drift apart | Editor features get stripped on save, or unsafe HTML gets through | One shared allowlist module, with a round-trip unit test (editor output → sanitise → identical) |
| The 16-course cap enforced only in the UI | Cap bypassed through the API | Database trigger (C-11) plus a database-level test |
| Scheduled posts need time-based rendering | Posts don't go live without a redeploy | Dynamic rendering or `revalidate ≤ 300` on blog and sitemap routes (DECISIONS #8) |
| Baseline captured on macOS only | A CI on Linux would fail visual tests | Generate a Linux baseline from the same commit if CI is added |
| Seeded DB content differs from the current JSON | Visual diffs on blog and courses | P1 seeds exactly the current `data/blogs.json` and `src/data/courses.ts` content |
| `/admin` is fully replaced | The old panel's homepage and settings editing (content.json) is lost | Out of scope per the SOW. Homepage copy stays in code, and settings editing isn't part of the SOW |

## Open client inputs

| # | Input | Needed by | Blocks |
|---|---|---|---|
| 1 | Supabase project (URL, anon key, service-role key) in `.env.local` | P1 | P1–P5 live DB tests (mocked until then) |
| 2 | The three staff emails and which role each gets | P2 | A-01 |
| 3 | The final list of up to 16 approved courses and their content (overview, duration, eligibility, credential, fees, batches, modules, FAQs) | P4 | C-12 content (the existing 18 catalogue entries are seeded as drafts or published as instructed) |
| 4 | Trainer photos, names and bios | P4 | C-05 |
| 5 | Confirmed business address and opening hours | P5 | S-09 EducationalOrganization block |
| 6 | Resend account and `novelle.ae` domain verification (DNS) | P5 | D-02 live sending |
| 7 | Handover PDF items to confirm: Body Treatment → "Slimming Body Treatment"; Laser section only "Laser Hair Reduction" and "Laser Aesthetics"; Semi Permanent Makeup without skin content; Beauty Therapy Training Levels 1–3; CIBTAC Levels 1–3; Short Courses list (Hydra Facial, Manual Facial, Micro Needling, Superficial Chemical Peel, Microdermabrasion, Oxygeneo, Hair Restoration Therapy, Advance Dermacosmetics, Electrolysis); Laser Hair Reduction Technician course; Furless site as structure reference; **removing the Founders section for now** | P4 (as course content) | Course content and the Founders decision (DECISIONS #3) |
| 8 | Vercel project access and the production domain | P6 | Deployment, D-03 on production |
