# Progress

Updated after every task. The newest entry is at the top.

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
- [x] `CLAUDE.md` project rules
- [x] `docs/SOW_SPEC.md` (61 requirements), `docs/DECISIONS.md`, `docs/FINAL_RUNBOOK.md` skeleton
- [x] `docs/PLAN.md`
- [x] Vitest and Playwright harness, smoke tests, `npm run verify`
- [x] Visual baseline captured and committed (33 snapshots, 11 routes × 3 widths, stable across 4 runs)
- [x] `.env.example`
- [x] `npm run verify` passes (with `TEST_PORT=3100` locally)

**Next:** P1, database + RLS + storage + seed. Needs a Supabase project (see PLAN.md open inputs).
