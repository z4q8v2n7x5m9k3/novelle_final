# Handover

## What was delivered
- The existing Al Novelle website with its design kept, now reading its content from a database.
- A staff admin at `/admin`: articles, courses (up to 16 published), trainers, media, SEO, site settings, users, two roles and two-step verification.
- Enquiry forms with spam protection, search-engine metadata and structured data, and faster pages.
- Security headers, a daily maintenance job and an encrypted weekly backup.

Status of each requirement: [SOW_COMPLIANCE.md](SOW_COMPLIANCE.md). What is left before launch: the checklist at the top of [FINAL_RUNBOOK.md](FINAL_RUNBOOK.md).

## Architecture
| Part | Where | Notes |
|---|---|---|
| Website and admin | Next.js on Vercel | Branch `main` is production |
| Database, sign-in, images | Supabase, project `al-novelle`, region `ap-south-1` | Row-level security on every table; tables in [database.md](database.md) |
| Email | Resend | Enquiries, plus Supabase's invitation and reset emails |
| Daily job | `vercel.json` → `/api/cron/daily` | Keeps the Free-plan database awake; clears old rate limits |
| Weekly backup | `.github/workflows/backup.yml` | [BACKUP_RESTORE.md](BACKUP_RESTORE.md) |

Requests pass through `src/proxy.ts` (session refresh, security headers). Every admin API calls `requireRole` first; the database's own rules are the second check.

## Environments
| | Address | Database | Search engines |
|---|---|---|---|
| Local | `http://localhost:3000` | whichever `.env.local` names | blocked |
| Preview (any branch) | `*.vercel.app` | **live** | blocked |
| Production (`main`) | `https://novelle.ae` | live | allowed |

## Run, test, deploy
```bash
npm ci
```
```bash
npm run dev
```
```bash
npm run verify
```
```bash
npm run test:db
```
The browser tests use the database in `.env.local` with throwaway accounts and clean up after themselves. They briefly change live settings and course positions and put them back, so do not run them while staff are editing.

To deploy, merge into `main`. To undo, use **Vercel → Deployments → Instant Rollback**. That does not undo database changes: new migrations in `supabase/migrations/` are applied with `npx supabase db push`, never edited in the dashboard.

## Where things live
| To change | Look in |
|---|---|
| Public pages | `src/app`, `src/components` |
| Admin screens and APIs | `src/app/admin`, `src/components/admin`, `src/app/api/admin` |
| Security headers and allowed embed hosts | `src/lib/security/headers.ts` |
| Rate limits | `src/lib/auth/rate-limit-policy.ts` |
| Why something is the way it is | [DECISIONS.md](DECISIONS.md) |

A new outside service (analytics, chat, another video host) is blocked until it is added to the allowed hosts.

## 30-day defect support
For 30 days from launch, anything in the SOW that does not work as described is fixed at no charge. New features, content entry, design changes and third-party outages are not included. Report the page address, what you did, what you expected, what happened, and a screenshot. *(The signed agreement takes precedence over this summary.)*

## Data and account handover
1. Transfer to the client's own accounts: the GitHub repository, the Vercel project, the Supabase project (organisation transfer) and the Resend account.
2. Create the 3 client accounts, then remove the temporary owner account (FINAL_RUNBOOK §4).
3. Replace every key after the transfer: Supabase keys and database password, Resend key, `CRON_SECRET`, `BACKUP_PASSPHRASE`. Update Vercel and GitHub, then redeploy.
4. Hand over one decrypted backup and a copy of the `media` bucket privately. They contain personal data.

Staff guide: [ADMIN_GUIDE.md](ADMIN_GUIDE.md).
