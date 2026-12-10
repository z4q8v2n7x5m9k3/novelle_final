# Al Novelle Academy website

The public website and staff admin for Al Novelle Academy (Abu Dhabi): courses, a blog, enquiry forms, SEO and site settings. All content lives in Supabase and is edited at `/admin`.

- **Stack:** Next.js 16 (App Router, TypeScript strict), React 19, Supabase (Postgres with row-level security, Auth, Storage), Resend for email, Vercel hosting.
- **Contract:** [`docs/SOW_SPEC.md`](docs/SOW_SPEC.md). Status per requirement: [`docs/SOW_COMPLIANCE.md`](docs/SOW_COMPLIANCE.md).
- **Handover:** [`docs/HANDOVER.md`](docs/HANDOVER.md) (architecture, environments, support). Owner setup steps: [`docs/FINAL_RUNBOOK.md`](docs/FINAL_RUNBOOK.md). Staff guide: [`docs/ADMIN_GUIDE.md`](docs/ADMIN_GUIDE.md).

## Requirements

- Node.js 22 (developed on 22.22.2) and npm.
- A Supabase project (URL, anon key, service-role key). For database tests, nothing else: they run against an embedded Postgres.
- Optional: a Resend API key (without it the enquiry forms show an error with WhatsApp and phone fallbacks, never a false success).

## Setup

```bash
npm ci
cp .env.example .env.local   # then fill in the values; every variable is explained in the file
npm run dev                  # http://localhost:3000
```

`npm ci` also copies the self-hosted TinyMCE editor into `public/tinymce/` (ignored by git).

Database schema lives in `supabase/migrations/` and is the source of truth. To seed content: `npm run db:seed`. To create a staff account: `npm run admin:create -- --email person@example.com --name "Full Name" --role admin` (or `content_editor`).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` / `npm run typecheck` | ESLint and `tsc --noEmit` |
| `npm test` | Unit tests (Vitest) |
| `npm run test:db` | Database tests: migrations, RLS policies and functions on an embedded Postgres |
| `npm run test:e2e` | End-to-end tests (Playwright) on a production build, including the visual baseline |
| `npm run test:visual` | Visual baseline only (36 snapshots: 12 pages at 375, 768 and 1440 px; captured on macOS) |
| `npm run verify` | The quality gate: build, lint, typecheck, unit and e2e, stopping at the first failure |
| `npm run db:types` | Regenerate `src/types/database.ts` from a local Supabase |
| `node scripts/lighthouse.mjs <base> <course> <post>` | Lighthouse mobile reports into `docs/lighthouse/` |

E2E tests need `.env.local` with Supabase keys; they create throwaway staff accounts and remove them afterwards. Set `TEST_PORT` to run on a port other than 3000 (the suite also uses the next two ports).

## Project layout

```
src/app/            routes: public pages, /admin, /api (admin APIs, enquiries, cron)
src/components/     public site components; admin/ holds the admin UI kit and editors
src/lib/            data access, auth and roles, validation (zod), SEO, enquiry email, settings
src/proxy.ts        session refresh, admin redirects, noindex outside production
supabase/           migrations, auth email templates, local config
scripts/            seeding, admin account creation, type generation, Lighthouse, OG image
tests/              unit/, db/, e2e/, visual/ (baseline snapshots), support/
docs/               spec, plan, decisions, progress, runbook, handover, admin guide
```

## Rules for changes

See [`docs/PROJECT_RULES.md`](docs/PROJECT_RULES.md): the design must stay pixel-identical to the visual baseline, secrets come only from environment variables, every admin API checks the user's role first, and `npm run verify` must pass before a commit. Decisions are logged in [`docs/DECISIONS.md`](docs/DECISIONS.md).
