/**
 * Throwaway staff accounts for the auth e2e suite (A-02..A-09). Created by tests/global-setup.ts
 * with the service role and deleted by tests/global-teardown.ts. Only accounts whose email
 * starts with E2E_EMAIL_PREFIX are ever touched; the owner account is never read or changed.
 * Passwords are random per run, kept in a git-ignored 0600 file, and never printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const E2E_EMAIL_PREFIX = 'novelle-e2e-';
export const E2E_EMAIL_DOMAIN = 'example.com';
export const STATE_FILE = path.resolve(__dirname, '..', '..', '..', 'node_modules', '.cache', 'novelle-e2e', 'users.json');

export type E2EUser = { id: string; email: string; password: string; role: 'admin' | 'content_editor'; totpSecret?: string };
/** courseEditor is a second content editor for the course suites, so their sign-ins never share the per-email login limit (5 per 15 min) with the blog and auth suites; securityAdmin does the same for the security suite. */
export type E2EState = { admin: E2EUser; editor: E2EUser; courseEditor: E2EUser; mfa: E2EUser; reset: E2EUser; securityAdmin: E2EUser; /** An auth user nobody gave a role. */ norole: Omit<E2EUser, 'role'> };

export function loadEnv() {
  const envFile = path.resolve(__dirname, '..', '..', '..', '.env.local');
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
}

/** Why the user-backed tests cannot run, or null when they can. */
export function missingServiceRole(): string | null {
  loadEnv();
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return 'NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY not set';
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return 'SUPABASE_SERVICE_ROLE_KEY not set in .env.local (FINAL_RUNBOOK §3): test users cannot be created';
  }
  return null;
}

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

export function serviceClient(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, opts);
}

export function anonClient(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, opts);
}

export function isE2EEmail(email: string | undefined): boolean {
  return Boolean(email && email.startsWith(E2E_EMAIL_PREFIX) && email.endsWith(`@${E2E_EMAIL_DOMAIN}`));
}

export function readState(): E2EState | null {
  if (!fs.existsSync(STATE_FILE)) return null;
  return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as E2EState;
}

export function writeState(state: E2EState) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state), { mode: 0o600 });
}

export function clearState() {
  fs.rmSync(STATE_FILE, { force: true });
}

/** Deletes every leftover e2e account (from this or an aborted earlier run). */
export async function deleteE2EUsers(db: SupabaseClient): Promise<number> {
  let deleted = 0;
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    for (const u of data.users) {
      if (!isE2EEmail(u.email)) continue;
      const { error: delError } = await db.auth.admin.deleteUser(u.id);
      if (delError) throw new Error(`deleteUser failed: ${delError.message}`);
      deleted++;
    }
    if (data.users.length < 200) break;
  }
  return deleted;
}
