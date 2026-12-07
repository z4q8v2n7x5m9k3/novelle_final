# SOW compliance

Every requirement in [SOW_SPEC.md](SOW_SPEC.md), its status and the evidence. Test files can be re-run with `npm run verify` and `npm run test:db`; the latest results are in [PROGRESS.md](PROGRESS.md).

| Status | Count |
|---|---|
| Done | 56 |
| Done with documented deviation | 1 |
| Client input needed | 4 |
| **Total** | **61** |

"Client input needed" means the software side is built and tested, and the rest waits on information or access only the client or owner has.

## B: Blog CMS
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| B-01 | Create article | Done | `tests/e2e/blog.spec.ts`: full post in TinyMCE; `tests/e2e/blog-api.spec.ts`: 400 with field errors |
| B-02 | Edit article | Done | `tests/e2e/blog.spec.ts`: text typed during the first save is kept; `tests/e2e/blog-api.spec.ts`: update and stale writes; `tests/db/blog-cms.test.ts` |
| B-03 | Delete article with confirmation | Done | `tests/e2e/blog.spec.ts`: delete removes it everywhere |
| B-04 | Draft status | Done | `tests/e2e/blog.spec.ts`: draft is 404; `tests/db/rls.test.ts` |
| B-05 | Scheduled publishing | Done | `tests/e2e/blog.spec.ts`: a scheduled post goes live by itself, no redeploy |
| B-06 | Publish and unpublish | Done | `tests/e2e/blog.spec.ts`: publish and unpublish |
| B-07 | Classic editor (TinyMCE, self-hosted) | Done | `RichTextEditor.tsx`: self-hosted, gpl, H1–H4 and source view; the CSP (`tests/e2e/security.spec.ts`) blocks any other script host |
| B-08 | Links in the editor | Done | `tests/e2e/blog.spec.ts`: new-tab, nofollow and sponsored links made in the editor, checked on the public page; `tests/unit/sanitize.test.ts` |
| B-09 | Video embeds (YouTube and Vimeo only) | Done | `tests/e2e/security.spec.ts`: YouTube and Vimeo players in a preview; `tests/unit/sanitize.test.ts` |
| B-10 | Inline images | Done | `tests/e2e/blog.spec.ts`: an image without alt text cannot be saved; left, centre and right alignment on the public page; `tests/unit/blog-helpers.test.ts`: library images only |
| B-11 | Article fields | Done | `tests/e2e/blog.spec.ts`: all fields, and the publish date kept, backdated, scheduled or now; `tests/unit/qa-fixes.test.ts`; `tests/db/blog-cms.test.ts`: categories and tags |
| B-12 | Slugs | Done | `tests/unit/validation.test.ts`; `tests/db/blog-cms.test.ts`: duplicate slug; `tests/db/integrity.test.ts` |
| B-13 | Public blog reads from the database, design unchanged | Done | `tests/visual/baseline.spec.ts`; `tests/db/seed.test.ts`: legacy slugs live; `tests/e2e/seo.spec.ts`: old URLs resolve |
| B-14 | Slug change redirects | Done with documented deviation | `tests/e2e/blog.spec.ts`, `tests/db/integrity.test.ts` (chains collapse). Answers **308** rather than 301; search engines treat them the same (DECISIONS #56) |
| B-15 | HTML sanitisation | Done | `tests/unit/sanitize.test.ts`; `tests/e2e/blog.spec.ts`: XSS never reaches public HTML |

## C: Courses
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| C-01 | Course template | Done | `tests/e2e/courses.spec.ts`: template, 404, mobile; visual baseline at 3 widths |
| C-02 | Course core fields | Done | `tests/e2e/courses.spec.ts`: full course, one H1, text typed during the first save kept; `tests/unit/courses.test.ts` |
| C-03 | Course details | Done | `tests/e2e/courses.spec.ts`: empty fields and sections hidden, never "N/A"; content is the client's to fill in |
| C-04 | Batch schedules | Done | `tests/unit/courses.test.ts`: past batches hidden, date order |
| C-05 | Trainer | Done | `tests/e2e/course-api.spec.ts`: trainers; `tests/e2e/courses.spec.ts`. Real trainer details are the client's to add |
| C-06 | Curriculum modules | Done | `tests/db/course-cms.test.ts`: reordered modules keep the new order |
| C-07 | Course FAQs | Done | `tests/e2e/courses.spec.ts`: reordered modules and FAQs shown in the new order publicly; `tests/unit/courses.test.ts`: FAQPage only when FAQs exist |
| C-08 | Enquiry call to action | Done | `tests/e2e/courses.spec.ts`: Enquire pre-selects; `tests/unit/enquiry-route.test.ts`: title in the email |
| C-09 | Course lifecycle in the admin | Done | `tests/e2e/courses.spec.ts`: draft, publish, rename, unpublish |
| C-10 | Course ordering | Done | `tests/e2e/course-api.spec.ts`: reorder; `tests/db/course-cms.test.ts` |
| C-11 | Published course cap (16) | Done | `tests/db/integrity.test.ts`: 17th refused, including concurrently; `tests/e2e/courses.spec.ts`: limit message |
| C-12 | Public course listing | Done | `tests/e2e/course-api.spec.ts`: published only; visual baseline. **Client to confirm** which 16 courses (DECISIONS #68) |
| C-13 | Per-course SEO | Done | `tests/e2e/courses.spec.ts`: social share image and its fallback; `tests/unit/courses.test.ts`: course SEO |

## S: SEO
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| S-01 | SEO title and description editing | Done | `tests/e2e/blog.spec.ts`, `tests/e2e/settings.spec.ts`: edits appear in the page head; `tests/unit/blog-helpers.test.ts`: fallbacks and counters |
| S-02 | Per-item indexing controls | Done | `tests/unit/blog-helpers.test.ts`, `tests/unit/courses.test.ts`; `tests/e2e/seo.spec.ts` |
| S-03 | Metadata for existing pages | Done | `tests/e2e/seo.spec.ts`: crawl of every public route |
| S-04 | Dynamic sitemap.xml | Done | `tests/e2e/seo.spec.ts`: lastmod, exclusions |
| S-05 | robots.txt | Done | `tests/e2e/seo.spec.ts`: production and preview robots |
| S-06 | Article JSON-LD | Done | `tests/e2e/smoke.spec.ts`: the academy is an Organization author; `tests/unit/seo-p5.test.ts`: BlogPosting |
| S-07 | Course JSON-LD | Done | `tests/unit/courses.test.ts`, `tests/unit/seo-p5.test.ts` |
| S-08 | Breadcrumbs JSON-LD | Done | `tests/unit/seo-p5.test.ts`: breadcrumbs |
| S-09 | Sitewide JSON-LD | Client input needed | Organization and WebSite are live (`tests/unit/seo-p5.test.ts`). **Needed:** confirmed address, hours and map position; until then that block is omitted, as the requirement says |
| S-10 | FAQPage only where real FAQs exist | Done | `tests/unit/seo-p5.test.ts`, `tests/unit/courses.test.ts` |
| S-11 | No fake ratings, valid markup | Client input needed | No rating markup; all JSON-LD parses (`tests/e2e/seo.spec.ts`). **Needed:** the external validator check on the live domain (FINAL_RUNBOOK §5a; the spec schedules it for P7) |

## M: Media
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| M-01 | Server-only upload route | Done | `tests/e2e/blog-api.spec.ts`, `tests/db/integrity.test.ts`: no client write to the bucket; `tests/e2e/auth.spec.ts`: 401 |
| M-02 | Type and size limits | Done | `tests/unit/media.test.ts`: types and 8 MB |
| M-03 | Magic-byte verification | Done | `tests/unit/media.test.ts`: renamed .exe refused |
| M-04 | WebP conversion | Done | `tests/unit/media.test.ts`: WebP, 2000 px, no metadata; `tests/e2e/blog-api.spec.ts` |
| M-05 | Images render with next/image | Done | `next/image` on blog and course pages; `remotePatterns` in `next.config.ts`. Images inside article text stay as plain `<img>` (the requirement says "where feasible") |

## A: Security and access
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| A-01 | Admin accounts and roles | Client input needed | Roles, sign-up off and `admin:create` are built: `tests/db/integrity.test.ts` (role only from app_metadata, last admin); `tests/db/access-hardening.test.ts`, `tests/e2e/auth.spec.ts`: a user with no role gets 403 and no data. **Needed:** the 3 staff names and emails, and the dashboard switch that turns sign-up off (FINAL_RUNBOOK §3a) |
| A-02 | Login and logout | Done | `tests/e2e/auth.spec.ts`: login returns to next, logout ends the session |
| A-03 | Password reset | Done | `tests/e2e/auth.spec.ts`: reset through a recovery link, old password refused, new one works; bogus link refused. Branded delivery depends on SMTP (runbook §3a) |
| A-04 | Sessions | Done | `src/lib/supabase/cookies.ts`; `tests/e2e/auth.spec.ts` checks the cookies are httpOnly and nothing is readable from the page, and that an expired access token is refreshed and the session continues |
| A-05 | TOTP MFA | Done | `tests/db/access-hardening.test.ts`: the database refuses aal1 and allows aal2; `tests/e2e/auth.spec.ts`: aal1 session refused until the TOTP code; `tests/e2e/blog-api.spec.ts`, `tests/e2e/course-api.spec.ts`: 403 while MFA is pending |
| A-06 | Route protection | Done | `tests/e2e/auth.spec.ts`: login redirect; every /api/admin route returns 401; `tests/unit/auth-access.test.ts`: 403 |
| A-07 | Role separation | Done | `tests/e2e/auth.spec.ts`: editor gets 403 on Users; `tests/db/rls.test.ts`: editor cannot change any role |
| A-08 | Login rate limiting | Done | `tests/e2e/auth.spec.ts`: 6th attempt limited; `tests/db/rate-limit.test.ts` |
| A-09 | Legacy passcode removed | Done | `tests/unit/no-passcode.test.ts`. The old passcode is still in `main`'s public history but opens nothing |
| A-10 | Row-level security | Done | `tests/db/rls.test.ts`: RLS forced on every table; anon has no write privilege |
| A-11 | Secrets hygiene | Done | `server-only` makes the build fail on a client import; P6 scan: no secret in branch history, files or `.next/static` (DECISIONS #98) |

## D: Integration and delivery
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| D-01 | Visual parity with the baseline | Done | `tests/visual/baseline.spec.ts`, 36 snapshots; intentional differences are in DECISIONS |
| D-02 | Enquiry form hardening | Client input needed | Built: `tests/e2e/enquiry.spec.ts`, `tests/unit/enquiry-route.test.ts` (mock Resend). **Needed:** Resend key and domain DNS, then one real test email (FINAL_RUNBOOK §5). Programme is optional (DECISIONS #90) |
| D-03 | Lighthouse targets | Done | `docs/lighthouse/after/summary.json`: Performance 100, Accessibility 96–97, SEO 100, Best Practices 100. Measured before the P6 security headers |
| D-04 | Zero runtime filesystem writes | Done | No `fs` use in `src/` (search repeated in P6; DECISIONS #95) |
| D-05 | Handover documents | Done | `ADMIN_GUIDE.md`, `FINAL_RUNBOOK.md`, `HANDOVER.md` |
| D-06 | Quality gate | Done | `npm run verify` result in PROGRESS (QA fixes), including a check that live data is identical after the run (`tests/e2e/support/live-data.ts`); `npm audit` 0 (DECISIONS #94) |

## Accepted limits
- **Leaked-password check:** needs the Supabase Pro plan. The rule of 10 characters with letters and digits applies instead.
- **Fonts** are self-hosted rather than loaded with `next/font`, to keep the design unchanged (DECISIONS #96).
- **Handover PDF items** (course categories, CIBTAC levels, Short Courses, Founders removal) are client inputs, not SOW requirements (PLAN.md).
- The homepage testimonial section shows a "4.9" rating as text. It is not sent to Google as rating data; the client should confirm it is accurate, that the testimonials are genuine, and send a photo of Aisha Al Mansoori (or keep the initials).
