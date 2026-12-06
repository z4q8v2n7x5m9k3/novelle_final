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
1. Create a project at https://supabase.com/dashboard. Choose the region closest to the UAE (e.g. Mumbai `ap-south-1` or Frankfurt `eu-central-1`) and save the database password in your password manager.
2. In **Project Settings → API**, copy the Project URL, the `anon` key and the `service_role` key into `.env.local` as `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`.
3. Log the CLI in (this opens a browser):
   ```bash
   npx supabase login
   ```
4. Link this repo to the project. The project ref is the `xxxx` in `https://xxxx.supabase.co`. The CLI asks for the database password.
   ```bash
   npx supabase link --project-ref YOUR_PROJECT_REF
   ```
5. Preview, then apply, the migrations:
   ```bash
   npx supabase db push --dry-run
   ```
   ```bash
   npx supabase db push
   ```
6. Seed the existing content (4 posts, the course catalogue as drafts, trainers, settings). This uses the service-role key from `.env.local`, is safe to re-run, and never overwrites edits.
   ```bash
   npm run db:seed
   ```
7. Regenerate types against the linked project and commit the result if it differs:
   ```bash
   npx supabase gen types typescript --linked > src/types/database.ts
   ```
8. Check in the dashboard:
   - **Storage:** bucket `media` exists, is public, has an 8 MB limit and accepts `image/webp` only. Do **not** add any policies to it.
   - **Database → Tables:** all 16 tables show "RLS enabled".
9. Auth settings (dashboard → **Authentication**):
   1. **Sign In / Providers → Email:** turn **off** "Allow new users to sign up" (A-01).
   2. **Multi-Factor:** enable **TOTP** (Authenticator app), both enrolment and verification (A-05).
   3. **URL Configuration:** set the Site URL and Redirect URLs. _Exact values added in P2._
   4. **SMTP:** set a custom SMTP sender for password-reset emails. _Added in P2/P5._
10. Publish the approved courses from the admin once P4 is live. Only 16 can be published; the database enforces this.

## 4. Admin accounts (filled in during P2)
1. _Create the three staff accounts and assign roles: added in P2._

## 5. Resend (filled in during P5)
1. _Verify the `novelle.ae` domain in Resend, add DNS records, set `ENQUIRY_FROM_EMAIL`: added in P5._

## 6. Vercel (filled in during P6)
1. _Project settings, environment variables per environment, domain: added in P6._
