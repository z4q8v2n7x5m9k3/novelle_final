import { execFileSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';
import { startEmbedded } from './embedded';

export type DbTestContext = {
  mode: 'supabase-local' | 'embedded' | 'none';
  url: string | null;
  skipReason: string | null;
  /** Only in supabase-local mode: HTTP API for storage/auth tests. */
  http: { url: string; anonKey: string; serviceKey: string } | null;
};

declare module 'vitest' {
  export interface ProvidedContext {
    db: DbTestContext;
  }
}

function hasDocker(): boolean {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore', timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}

/** Reads `supabase status -o env` when a local stack is running. Values are never printed. */
function localSupabase(): DbTestContext | null {
  if (!hasDocker()) return null;
  try {
    const out = execFileSync('npx', ['supabase', 'status', '-o', 'env'], { encoding: 'utf-8', timeout: 60_000 });
    const env = Object.fromEntries(
      out
        .split('\n')
        .map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/))
        .filter((m): m is RegExpMatchArray => m !== null)
        .map((m) => [m[1], m[2]]),
    );
    if (!env.DB_URL || !env.API_URL || !env.ANON_KEY || !env.SERVICE_ROLE_KEY) return null;
    return {
      mode: 'supabase-local',
      url: env.DB_URL,
      skipReason: null,
      http: { url: env.API_URL, anonKey: env.ANON_KEY, serviceKey: env.SERVICE_ROLE_KEY },
    };
  } catch {
    return null;
  }
}

export default async function setup(project: TestProject) {
  const explicit = process.env.SUPABASE_DB_URL;
  if (explicit) {
    const host = new URL(explicit).hostname;
    if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
      throw new Error('DB tests mutate data: SUPABASE_DB_URL must point at a local database.');
    }
    project.provide('db', { mode: 'supabase-local', url: explicit, skipReason: null, http: null });
    return;
  }

  const local = localSupabase();
  if (local) {
    project.provide('db', local);
    return;
  }

  try {
    const embedded = await startEmbedded();
    project.provide('db', { mode: 'embedded', url: embedded.url, skipReason: null, http: null });
    return async () => {
      await embedded.stop();
    };
  } catch (err) {
    project.provide('db', {
      mode: 'none',
      url: null,
      skipReason: `No local Supabase stack (Docker) and embedded Postgres failed to start: ${(err as Error).message}`,
      http: null,
    });
  }
}
