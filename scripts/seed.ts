/**
 * npm run db:seed [-- --overwrite]
 *
 * Imports the content that exists in the repo today (4 blog posts, the course catalogue as
 * drafts, trainers, site settings). Safe to run repeatedly: existing rows (matched on slug/key)
 * are left untouched unless --overwrite is given, so admin edits are never clobbered.
 *
 * Target, first match wins:
 *   DATABASE_URL                                          direct Postgres (e.g. local stack
 *                                                         postgresql://postgres:postgres@127.0.0.1:54322/postgres)
 *   NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY  cloud project via REST (service role)
 * Variables are read from the environment, then .env.local. Values are never printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import { buildSeedPlan } from './lib/seed-plan';
import { PgSeedWriter, SupabaseSeedWriter, applySeedPlan, type SeedSummary } from './lib/seed-apply';

const envFile = path.resolve(__dirname, '..', '.env.local');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

function report(target: string, summary: SeedSummary, overwrite: boolean) {
  const lines = Object.entries(summary).map(([t, s]) => `  ${t}: ${s.planned}`);
  process.stdout.write(`Seed applied to ${target} (${overwrite ? 'overwrite' : 'insert missing only'}):\n${lines.join('\n')}\n`);
}

async function main() {
  const overwrite = process.argv.includes('--overwrite');
  const plan = buildSeedPlan();

  if (process.env.DATABASE_URL) {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      await client.query('begin');
      const summary = await applySeedPlan(plan, new PgSeedWriter(client), overwrite);
      await client.query('commit');
      report('postgres (DATABASE_URL)', summary, overwrite);
    } catch (err) {
      await client.query('rollback');
      throw err;
    } finally {
      await client.end();
    }
    return;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('Set DATABASE_URL, or NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (in .env.local).');
  }
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const summary = await applySeedPlan(plan, new SupabaseSeedWriter(client), overwrite);
  report(`supabase (${new URL(url).host})`, summary, overwrite);
}

main().catch((err) => {
  process.stderr.write(`Seed failed: ${(err as Error).message}\n`);
  process.exit(1);
});
