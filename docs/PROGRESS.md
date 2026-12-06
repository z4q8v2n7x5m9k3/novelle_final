# Progress

Updated after every task. The newest entry is at the top.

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
