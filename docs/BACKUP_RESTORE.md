# Backups and restore

`.github/workflows/backup.yml` saves the database every Sunday at 02:30 UTC and keeps each copy for 90 days. Scheduled workflows only run from the default branch, so it starts once this work is merged into `main`.

**In the backup:** all website content and settings, staff profiles, staff sign-in accounts (passwords in hashed form), and `media-files.csv`, a list of the uploaded images.
**Not in the backup:** the image files themselves, two-step verification set-ups (staff set it up again) and the dashboard's Auth settings (FINAL_RUNBOOK §3a).

The file is encrypted because anyone signed in to GitHub can download artifacts from a public repository. **Without the passphrase a backup cannot be opened.** Keep it in a password manager, not only in GitHub, which never shows it again.

## Set up (once)
1. Supabase dashboard → **Connect** → **Session pooler** → copy the URI (port 5432). Use the pooler: GitHub's machines cannot reach the direct address. Replace `[YOUR-PASSWORD]` with the database password (reset it under **Project Settings → Database** if unknown; percent-encode special characters).
2. Make a passphrase and store it in your password manager:
   ```bash
   openssl rand -base64 32
   ```
3. GitHub → repository → **Settings → Secrets and variables → Actions → New repository secret**. Add `SUPABASE_DB_URL` (step 1) and `BACKUP_PASSPHRASE` (step 2).
4. After the merge to `main`: **Actions → Weekly backup → Run workflow**. A green tick and a `database-backup` artifact mean it works.
5. Do one restore drill into a spare Supabase project (below). **The workflow and these restore steps have not yet been run against the live project**, because they need the database password.

GitHub disables scheduled workflows in a public repository after 60 days without activity and emails the owner; click **Enable workflow** to resume.

## Back up by hand
Needs Docker. Put the URI in the variable without it landing in your shell history:
```bash
read -rs SUPABASE_DB_URL && export SUPABASE_DB_URL
```
```bash
docker run --rm -e SUPABASE_DB_URL postgres:17 sh -c 'pg_dump "$SUPABASE_DB_URL" --data-only --no-owner --schema=public' > public-data.sql
```
```bash
docker run --rm -e SUPABASE_DB_URL postgres:17 sh -c 'pg_dump "$SUPABASE_DB_URL" --data-only --no-owner --table=auth.users --table=auth.identities' > auth-data.sql
```
To keep the images too, download the `media` bucket:
```bash
npx supabase storage cp -r ss:///media ./media --linked --experimental
```

## Restore into a new, empty project
Always restore into a new project first, check it, then switch the site over. Never test on the live one.

1. GitHub → **Actions → Weekly backup** → choose a run → download `database-backup` and unzip it. Set `F` to the `.enc` file and decrypt (it asks for the passphrase):
   ```bash
   F=al-novelle-YYYY-MM-DD.tar.gz.enc
   ```
   ```bash
   mkdir -p restore && openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in "$F" | tar -xz -C restore
   ```
2. Create the new Supabase project (same region) and build the empty tables from this repository:
   ```bash
   npx supabase link --project-ref NEW_PROJECT_REF
   ```
   ```bash
   npx supabase db push
   ```
3. Load the data into the **new** project (paste its Session pooler URI when asked). It runs as one transaction: an error leaves the project empty.
   ```bash
   read -rs NEW_DB_URL && export NEW_DB_URL
   ```
   ```bash
   docker run --rm -e NEW_DB_URL -v "$PWD/restore:/r" postgres:17 sh -c 'psql "$NEW_DB_URL" -v ON_ERROR_STOP=1 --single-transaction -c "set session_replication_role = replica" -f /r/auth-data.sql -f /r/public-data.sql'
   ```
4. Upload the images from your copy into the new `media` bucket, keeping folder names; check against `restore/media-files.csv`. Image addresses in the content contain the old project's host. If the old project is gone, replace it in the two SQL files **before** step 3:
   ```bash
   sed -i.bak 's/OLD_PROJECT_REF\.supabase\.co/NEW_PROJECT_REF.supabase.co/g' restore/*.sql
   ```
5. Redo FINAL_RUNBOOK §3a on the new project, put its URL and keys in Vercel, and redeploy.
6. Check: sign in, open an article and a course, and compare counts with the old site.
7. Delete the `restore` folder: it holds personal data.

## Undo one mistake
For a single deleted article, decrypt as in step 1, find the row in `restore/public-data.sql` and re-enter it in the admin. Do not load a whole backup over the live site.
