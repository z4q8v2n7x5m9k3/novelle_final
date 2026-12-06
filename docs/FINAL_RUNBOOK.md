# Final runbook: owner steps

Every manual step the owner must do, in order. Each later prompt fills in its own section. Commands are copy-pasteable. Never paste secret values into this file.

## 1. Local environment
1. Copy the env template:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in each value in `.env.local` (see the comments in `.env.example`). `.env.local` is git-ignored. Never commit it.
3. Install dependencies and browsers:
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
8. Publish the approved courses from the admin once P4 is live. Only 16 can be published; the database enforces this.

## 3a. Supabase Auth settings (A-01 to A-05)
The Supabase MCP cannot change Auth settings, so these are dashboard steps. Open https://supabase.com/dashboard/project/apabrtqzwtwzkdttqaiq and go to **Authentication**. `supabase/config.jsonc` holds the same values for the local stack.

1. **Sign In / Providers → User Signups:** turn **off** "Allow new users to sign up". Staff accounts are created only with `npm run admin:create` (§4). Leave "Confirm email" **on**.
2. **Sign In / Providers → Email:**
   - "Secure password change": **on**.
   - "Minimum password length": `10`.
   - "Password requirements": **Letters and digits**.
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

## 4. Admin accounts (filled in during P2)
1. _Create the three staff accounts and assign roles: added in P2._

## 5. Resend (filled in during P5)
1. _Verify the `novelle.ae` domain in Resend, add DNS records, set `ENQUIRY_FROM_EMAIL`: added in P5._

## 6. Vercel (filled in during P6)
1. _Project settings, environment variables per environment, domain: added in P6._
