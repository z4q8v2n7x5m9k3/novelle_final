# Final runbook: owner steps

Every manual step the owner must do, in order. Each later prompt fills in its own section. Commands are copy-pasteable. Never paste secret values into this file.

## Pre-launch checklist (do these in order)
Details are in the sections named. Tick each one.

- [ ] 1. **Repository visibility.** It is **public** on GitHub. No secrets are in it, but consider **Settings → General → Change visibility → Private**. The old admin passcode in `main`'s history opens nothing and needs no action.
- [ ] 2. **Client information:** 3 staff names, emails and roles; the 16 courses and their content; trainers; address, hours and map position; social links; whether the "4.9" rating is accurate and the testimonials are genuine; a photo of Aisha Al Mansoori (initials are shown until then).
- [ ] 3. **Review and merge** `feature/sow-build` into `main`.
- [ ] 4. **Resend:** account, API key, `novelle.ae` DNS records (§5).
- [ ] 5. **Vercel:** project and environment variables, including `CRON_SECRET` (§6.1–6.2).
- [ ] 6. **Domain:** `novelle.ae`, with `www` redirecting to it (§6.3).
- [ ] 7. **Supabase Auth:** sign-ups off, Site URL, redirect URLs, SMTP through Resend, email templates (§3a). "Prevent leaked passwords" is Pro-only: accepted, skip it.
- [ ] 8. **Accounts:** create the 3 client accounts; each person sets a password and turns on two-step verification (§4).
- [ ] 9. **Backups:** add `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE` to GitHub, run once, do a restore drill ([BACKUP_RESTORE.md](BACKUP_RESTORE.md)).
- [ ] 10. **Content:** enter the client's information; switch on "Address … confirmed" once it is right.
- [ ] 11. **Post-launch smoke test** (§6.4).
- [ ] 12. **Google:** Search Console, sitemap, Rich Results Test (§5a).

## 1. Local environment
1. Copy the env template:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in each value in `.env.local` (see the comments in `.env.example`). `.env.local` is git-ignored. Never commit it.
3. Install dependencies and browsers. `npm ci` also copies the self-hosted TinyMCE editor into `public/tinymce` (`postinstall`; `dev` and `build` repeat the copy). If the blog editor ever shows a blank box, run `node scripts/copy-tinymce.mjs`:
   ```bash
   npm ci
   ```
   ```bash
   npx playwright install chromium
   ```
4. Run the full quality gate. If port 3000 is busy on your machine, set `TEST_PORT` to a free port:
   ```bash
   npm run verify
   ```
   ```bash
   TEST_PORT=3100 npm run verify
   ```

## 2. Local database for development (optional, recommended)
The DB tests run without Docker (embedded Postgres). Installing Docker additionally gives you the full local Supabase stack: Auth, Storage, Studio, and the 3 HTTP tests.
1. Install Docker Desktop (or OrbStack) and start it.
2. Start the local stack. The first run downloads the images.
   ```bash
   npx supabase start
   ```
3. Apply all migrations to a fresh local database:
   ```bash
   npx supabase db reset
   ```
4. Seed the local database:
   ```bash
   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run db:seed
   ```
5. Regenerate types from the local stack:
   ```bash
   npm run db:types
   ```
6. Run the DB tests. They detect the running stack automatically.
   ```bash
   npm run test:db
   ```

## 3. Supabase cloud project
**Status (P2):** project `al-novelle` (ref `apabrtqzwtwzkdttqaiq`, region `ap-south-1`) exists. All migrations in `supabase/migrations/` are applied, the content is seeded, and the security advisor reports 0 findings. `.env.local` already holds the project URL and anon key.

Owner steps still needed:
1. In the dashboard, open **Project Settings → API Keys** and copy the `service_role` key (legacy tab) or a new **Secret** key. Paste it into `.env.local` as `SUPABASE_SERVICE_ROLE_KEY=`. Never commit it, and never paste it into chat or a ticket.
2. Check the key works. This inserts nothing because the data is already there:
   ```bash
   npm run db:seed
   ```
3. To apply future migrations from your machine, log the CLI in and link the repo. The CLI asks for the database password; reset it under **Project Settings → Database** if you don't have it.
   ```bash
   npx supabase login
   ```
   ```bash
   npx supabase link --project-ref apabrtqzwtwzkdttqaiq
   ```
   ```bash
   npx supabase db push --dry-run
   ```
   The dry run must report that the remote database is up to date. The migration history already matches the files (DECISIONS #25).
4. Regenerate types after any schema change and commit the result if it differs:
   ```bash
   npx supabase gen types typescript --linked > src/types/database.ts
   ```
5. Check in the dashboard:
   - **Storage:** bucket `media` exists, is public, has an 8 MB limit and accepts `image/webp` only. Do **not** add any policies to it.
   - **Database → Tables:** all 16 tables show "RLS enabled".
   - **Advisors → Security Advisor:** no findings.
6. Without a service-role key, you can seed from the SQL editor: run the command below, then paste the output into **SQL Editor** and run it. It only inserts missing rows.
   ```bash
   npm run db:seed:sql
   ```
7. Auth settings: see §3a.
8. Courses (C-11, C-12). **Done on 2026-12-06 as an interim:** the first 16 catalogue courses are published in their old order, and `advanced-facial-techniques` is a draft (DECISIONS #68). The owner still needs to:
   1. Confirm the 16 courses with the client. To swap one, open **Admin → Courses**, click **Unpublish** on the course to drop, then **Publish** on the course to add. Only 16 can be published; the database enforces this.
   2. Fill in the client's course content in each course editor (curriculum, batches, FAQs, fees, banner image). Empty sections are hidden on the public page.
   3. Add the real trainers on **Admin → Authors & Trainers → Trainers** and link them to their courses in the course editor's **Trainers** section.
   4. Check the order on **Admin → Courses** (drag the handle or use the arrows). The first four published courses are the ones shown on the homepage.

## 3a. Supabase Auth settings (A-01 to A-05)
The Supabase MCP cannot change Auth settings, so these are dashboard steps. Open https://supabase.com/dashboard/project/apabrtqzwtwzkdttqaiq and go to **Authentication**. `supabase/config.jsonc` holds the same values for the local stack.

1. **Sign In / Providers → User Signups:** turn **off** "Allow new users to sign up". Staff accounts are created only with `npm run admin:create` (§4). Leave "Confirm email" **on**.
2. **Sign In / Providers → Email:**
   - "Secure password change": **on**.
   - "Minimum password length": `10`.
   - "Password requirements": **Letters and digits**.
   - "Prevent use of leaked passwords": needs the Pro plan, so leave it **off** (accepted). It is the one remaining security-advisor warning.
3. **Multi-Factor:** set "TOTP (App Authenticator)" to **Enabled** (enrol and verify). Leave Phone off.
4. **URL Configuration:**
   - **Site URL:** the value of `NEXT_PUBLIC_SITE_URL` for the environment the project serves. Use `https://novelle.ae` once production is live. Until then use `http://localhost:3100`.
   - **Redirect URLs:** add each of these:
     ```
     http://localhost:3100/**
     https://novelle.ae/**
     https://www.novelle.ae/**
     https://*-YOUR_VERCEL_TEAM_SLUG.vercel.app/**
     ```
     Replace `YOUR_VERCEL_TEAM_SLUG` with the team slug shown in your Vercel preview URLs (P6). The wildcard covers every preview deployment.
5. **Emails → SMTP Settings:** turn on "Enable custom SMTP". The default Supabase sender is limited to a few emails an hour and is not branded. Fill in:
   | Field | Value |
   |---|---|
   | Sender email | `website@novelle.ae` (the domain must be verified in Resend, §5) |
   | Sender name | `Al Novelle` |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | a Resend API key with "Sending access" (create it in Resend → API Keys; never commit it) |

   Then go to **Rate Limits** and raise "Rate limit for sending emails" to `30` per hour.
6. **Emails → Templates:** for each template below, paste the subject and the HTML from the repo file:
   | Template | Subject | Body file |
   |---|---|---|
   | Invite user | `You have been invited to the Al Novelle admin` | `supabase/templates/invite.html` |
   | Reset password | `Reset your Al Novelle admin password` | `supabase/templates/recovery.html` |

   Both links point to `/admin/auth/confirm` (token-hash flow), so they work on any domain in the redirect list.
7. Check the result: on `/admin/forgot-password`, request a reset for your own account. The email should come from `website@novelle.ae`, carry the Al Novelle design, and open `/admin/reset-password`.

## 4. Admin accounts (A-01)
Accounts are created from the command line. Public sign-up is off, so this (or the Users page) is the only way in. The command never creates or prints a password: Supabase emails the person a link to set their own.

Prerequisites: §3 done, including `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`, and the email settings in §3a (otherwise the invitation email uses Supabase's default sender, which is rate-limited).

1. Create the temporary owner admin (replace the placeholders). **Done on 2026-12-06** (display name "Owner"); continue at step 2:
   ```bash
   npm run admin:create -- --email OWNER_EMAIL --name "OWNER NAME" --role admin
   ```
   Expected output: `Invited OWNER_EMAIL as admin. They will receive an email to set their password.`
2. Open the email, click the link, set a password on `/admin/reset-password` (at least 10 characters, letters and numbers). You land on `/admin`.
3. Turn on two-step verification: **Account → Two-step verification → Set up**, scan the QR code, enter the 6-digit code.
4. Running the command again for an existing email is safe: it updates the name and role and emails a password-reset link instead.
5. Change a role later with the same command (`--role content_editor`) or on **Users** in the admin. The last active admin can't be demoted, deactivated or removed.

**Before handover, create the 3 client accounts with admin:create and remove the temporary owner account if the client requires it.**

```bash
npm run admin:create -- --email CLIENT_EMAIL_1 --name "CLIENT NAME 1" --role admin
```
```bash
npm run admin:create -- --email CLIENT_EMAIL_2 --name "CLIENT NAME 2" --role content_editor
```
```bash
npm run admin:create -- --email CLIENT_EMAIL_3 --name "CLIENT NAME 3" --role content_editor
```
(Roles are an example; use the ones the client confirms.) To remove the owner account: sign in as one of the client admins, open **Users**, and click **Remove** on the owner row. A user can't remove themselves.

## 5. Resend: enquiry emails (D-02)
The contact page form and the homepage “Book your visit” form email every enquiry to `ENQUIRY_TO_EMAIL` through Resend. Without a working key the forms show an error with WhatsApp and phone options; they never say “sent” when nothing was sent.

**5.1 Interim setup (works today, before DNS):**
1. Create a Resend account at https://resend.com (owner or client account) and open **API Keys → Create API key** (permission: *Sending access*, domain: *All domains*).
2. Put the key in `.env.local` (and later in Vercel, §6):
   ```bash
   RESEND_API_KEY=re_...
   ENQUIRY_TO_EMAIL=hello@novelle.ae
   ENQUIRY_FROM_EMAIL=
   ```
   With `ENQUIRY_FROM_EMAIL` empty the site sends from Resend's shared address `Al Novelle Website <onboarding@resend.dev>`. **Limit:** Resend only delivers mail from that shared sender to the email address of the Resend account itself, so create the Resend account with the admissions inbox (`ENQUIRY_TO_EMAIL`), or finish 5.2 first.
3. Test: open `/contact`, send an enquiry, check the inbox. Replying to the email answers the enquirer (reply-to is set to their address).

**5.2 Verify novelle.ae (do this before launch):**
1. Resend → **Domains → Add domain** → `novelle.ae`, region *Ireland (eu-west-1)* (closest to the UAE).
2. Resend shows the DNS records. Add each one exactly as shown at the DNS host of `novelle.ae`:
   - `MX` record on `send.novelle.ae` (feedback-smtp…amazonses.com, priority 10)
   - `TXT` (SPF) record on `send.novelle.ae`: `v=spf1 include:amazonses.com ~all`
   - `TXT` (DKIM) record on `resend._domainkey.novelle.ae`: the long `p=…` value
   - Recommended: `TXT` (DMARC) on `_dmarc.novelle.ae`: `v=DMARC1; p=none; rua=mailto:hello@novelle.ae`
   These sit on the `send.` subdomain, so they do not affect the existing mailboxes on `novelle.ae`.
3. Click **Verify DNS records** in Resend (DNS can take up to 48 h; usually minutes).
4. When the domain shows **Verified**, set the sender and redeploy:
   ```bash
   ENQUIRY_FROM_EMAIL="Al Novelle Website <website@novelle.ae>"
   ```
5. Send a test enquiry and confirm it arrives from `website@novelle.ae`, not in spam.

**5.3 Abuse protection (nothing to configure):** each IP can send 5 enquiries per 10 minutes and each email address 3 per hour; a hidden honeypot field and a minimum fill time silently drop bots. Limits live in `src/lib/auth/rate-limit-policy.ts`.

## 5a. Search engines: Rich Results and Search Console (S-05, S-06, S-07)
Run after the production deployment is live on `https://novelle.ae`.

**Rich Results Test (structured data):**
1. Open https://search.google.com/test/rich-results.
2. Test each URL: `https://novelle.ae/`, one course page (`/courses/<slug>`), one article (`/blog/<slug>`).
3. Expected: no errors. Detected items: *Organization* (all pages), *FAQ* (home and any course with FAQs), *Breadcrumbs* (courses, articles), *Article* (articles), *Course* (course pages). Warnings about optional fields are acceptable.
4. Local business details (address, opening hours, map position) are only published once **Admin → Site Settings → Business information → “Address … confirmed”** is switched on. Turn it on after the client confirms the address and hours.

**Google Search Console:**
1. Open https://search.google.com/search-console → **Add property → Domain** → `novelle.ae`.
2. Add the `TXT` verification record it shows at the DNS host, then click **Verify**.
3. **Sitemaps** → submit `https://novelle.ae/sitemap.xml`. Status should become *Success*.
4. **URL Inspection** → `https://novelle.ae/` → **Request indexing**.
5. Preview deployments (`*.vercel.app`) are never indexed: they serve `robots.txt` “Disallow: /” and an `X-Robots-Tag: noindex` header. Only the production deployment (`VERCEL_ENV=production`) is crawlable.

## 6. Vercel
**6.1 Project**
1. https://vercel.com/new → import the GitHub repository. Framework: Next.js; leave every build setting as it is.
2. **Settings → Git → Production Branch:** `main`. Every other branch gets a private preview address that search engines cannot index.

**6.2 Environment variables** (**Settings → Environment Variables**). Never set `VERCEL_ENV`; Vercel does.
| Variable | Production | Preview |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://novelle.ae` | `https://novelle.ae` |
| `NEXT_PUBLIC_SUPABASE_URL` | from Supabase | same |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from Supabase | same |
| `SUPABASE_SERVICE_ROLE_KEY` (Sensitive) | from Supabase | same |
| `RESEND_API_KEY` (Sensitive) | from Resend | leave out, so previews cannot email |
| `ENQUIRY_TO_EMAIL` | admissions inbox | same |
| `ENQUIRY_FROM_EMAIL` | `Al Novelle Website <website@novelle.ae>` | same |
| `CRON_SECRET` (Sensitive) | output of the command below | leave out |

```bash
openssl rand -hex 32
```
Previews use the **live** database: an edit made in a preview's admin is real.

Redeploy after changing a variable. `vercel.json` schedules `/api/cron/daily` at 03:00 UTC; it keeps the Free-plan database from being paused. After the first production deployment, open **Settings → Cron Jobs → Run** and check the log shows status 200.

**6.3 Domain**
1. **Settings → Domains → Add** `novelle.ae` (Production) and `www.novelle.ae` (**Redirect to** `novelle.ae`, 308).
2. Add the DNS records Vercel shows at the DNS host. Change only those; leave the `MX` records alone, or email stops.
3. Wait for both to show **Valid Configuration**.
4. HTTPS-only (HSTS) is sent for this hostname for two years, so keep HTTPS working. Subdomains are not affected.

**6.4 Post-launch smoke test**
1. Open `https://www.novelle.ae`: it lands on `https://novelle.ae`.
2. Open home, About, Courses, one course, Gallery, Blog, one article, Contact, on a computer and a phone.
3. Send one enquiry from `/contact` and one from the homepage. Both arrive.
4. Sign in at `/admin`, upload an image, publish a test article, see it on `/blog`, delete it.
5. Request a password reset: the branded email arrives and its link works.
6. Open `/sitemap.xml` and `/robots.txt`: both name `https://novelle.ae`, and robots does not say `Disallow: /` on its own.
