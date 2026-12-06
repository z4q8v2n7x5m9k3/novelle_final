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

## 2. Supabase project (filled in during P1/P2)
1. Create a Supabase project and copy the Project URL, the anon key and the service-role key into `.env.local`.
2. _Database migrations, storage bucket, auth settings (disable sign-ups, enable TOTP MFA) and SMTP: added in P1/P2._

## 3. Admin accounts (filled in during P2)
1. _Create the three staff accounts and assign roles: added in P2._

## 4. Resend (filled in during P5)
1. _Verify the `novelle.ae` domain in Resend, add DNS records, set `ENQUIRY_FROM_EMAIL`: added in P5._

## 5. Vercel (filled in during P6)
1. _Project settings, environment variables per environment, domain: added in P6._
