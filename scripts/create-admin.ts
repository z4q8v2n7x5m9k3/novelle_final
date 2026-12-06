/**
 * npm run admin:create -- --email person@example.com --name "Full Name" --role admin|content_editor
 *
 * Creates or updates one staff account (A-01, FINAL_RUNBOOK §4). Idempotent:
 *   - new email      -> Supabase sends an invitation email; the person sets their own password.
 *   - existing email -> role and name are updated; Supabase sends a password-reset email.
 * The role is written to app_metadata (service-role only, never user-editable) and to
 * public.profiles (what RLS reads). No password is ever created, printed or logged, and the
 * emailed links (which carry tokens) are never printed either.
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and
 * NEXT_PUBLIC_SITE_URL, read from the environment, then .env.local. Values are never printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { Database } from '../src/types/database';
import { ADMIN_CREATE_USAGE, parseAdminArgs } from './lib/admin-args';

const envFile = path.resolve(__dirname, '..', '.env.local');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) fail(`${name} is not set (see FINAL_RUNBOOK §3). Nothing was changed.`);
  return value;
}

async function findUser(admin: SupabaseClient<Database>, email: string): Promise<User | undefined> {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) fail('Could not list users. Check the service-role key.');
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit || data.users.length < 200) return hit;
  }
  return undefined;
}

async function main() {
  const parsed = parseAdminArgs(process.argv.slice(2));
  if (!parsed.ok) fail(`${parsed.error}\n${ADMIN_CREATE_USAGE}`);
  const { email, name, role } = parsed.args;

  const url = requireEnv('NEXT_PUBLIC_SUPABASE_URL');
  const anonKey = requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
  const serviceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
  const siteUrl = requireEnv('NEXT_PUBLIC_SITE_URL').replace(/\/+$/, '');
  const redirectTo = `${siteUrl}/admin/auth/confirm?next=/admin/reset-password`;
  const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const admin = createClient<Database>(url, serviceKey, opts);

  let user = await findUser(admin, email);
  let action: 'invited' | 'updated';

  if (!user) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name: name }, redirectTo });
    if (error || !data.user) fail(`Invitation failed: ${error?.message ?? 'no user returned'}.`);
    user = data.user;
    action = 'invited';
  } else {
    action = 'updated';
  }

  const { error: metaError } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: { ...user.app_metadata, role },
    user_metadata: { ...user.user_metadata, full_name: name },
  });
  if (metaError) fail(`Could not set the role: ${metaError.message}.`);

  const { error: profileError } = await admin
    .from('profiles')
    .upsert({ id: user.id, email, full_name: name, role }, { onConflict: 'id' });
  if (profileError) {
    if (profileError.message.includes('LAST_ADMIN')) fail('Refused: this would leave the site with no admin.');
    fail(`Could not update the profile: ${profileError.message}.`);
  }

  if (action === 'updated') {
    // Existing account: email a password-reset link instead of touching the password.
    const anon = createClient<Database>(url, anonKey, opts);
    const { error } = await anon.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) process.stdout.write(`Role saved, but the reset email could not be sent: ${error.message}\n`);
  }

  process.stdout.write(
    action === 'invited'
      ? `Invited ${email} as ${role}. They will receive an email to set their password.\n`
      : `Updated ${email} to ${role}. A password-reset email has been sent.\n`,
  );
}

main().catch((err: unknown) => fail(err instanceof Error ? err.message : String(err)));
