import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, describe, inject } from 'vitest';

export const dbContext = inject('db');

if (dbContext.skipReason) {
  // Visible in the test output so a skipped DB suite is never silent.
  process.stderr.write(`\n[test:db] SKIPPED: ${dbContext.skipReason}\n`);
}

/** describe() that is skipped (with the reason printed above) when no database is available. */
export const describeDb = dbContext.url ? describe : describe.skip;

/** describe() for tests that need Supabase's HTTP services (storage API, auth API). */
export const describeHttp = dbContext.http ? describe : describe.skip;
export const httpSkipReason =
  dbContext.mode === 'embedded'
    ? 'Embedded Postgres has no Supabase HTTP services (storage/auth APIs); run against the local stack (Docker) to execute.'
    : null;

let pool: pg.Pool | null = null;
export function getPool(): pg.Pool {
  if (!dbContext.url) throw new Error('No database available');
  pool ??= new pg.Pool({ connectionString: dbContext.url, max: 10 });
  return pool;
}

afterAll(async () => {
  await pool?.end();
  pool = null;
});

export type Actor =
  | { role: 'anon' }
  | { role: 'authenticated'; id: string; aal?: 'aal1' | 'aal2' }
  | { role: 'service_role' };

export const ANON: Actor = { role: 'anon' };
export const SERVICE: Actor = { role: 'service_role' };
export const user = (id: string, aal?: 'aal1' | 'aal2'): Actor => ({ role: 'authenticated', id, aal });

export type QueryOutcome = {
  ok: boolean;
  rows: Record<string, unknown>[];
  rowCount: number;
  code?: string;
  message?: string;
};

async function setActor(client: pg.PoolClient, actor: Actor) {
  // Role names come from the fixed union above, never from input.
  await client.query(`set local role ${actor.role}`);
  const claims =
    actor.role === 'authenticated'
      ? { sub: actor.id, role: 'authenticated', aud: 'authenticated', ...(actor.aal ? { aal: actor.aal } : {}) }
      : { role: actor.role };
  await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
}

/** Run as an actor inside a transaction that is ALWAYS rolled back. Errors become outcomes. */
export async function tryAs(actor: Actor, sql: string, params: unknown[] = []): Promise<QueryOutcome> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await setActor(client, actor);
    const res = await client.query(sql, params);
    return { ok: true, rows: res.rows, rowCount: res.rowCount ?? 0 };
  } catch (err) {
    const e = err as { code?: string; message: string };
    return { ok: false, rows: [], rowCount: 0, code: e.code, message: e.message };
  } finally {
    await client.query('rollback').catch(() => {});
    client.release();
  }
}

/** Run as an actor and COMMIT. Throws on error. */
export async function runAs(actor: Actor, sql: string, params: unknown[] = []) {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await setActor(client, actor);
    const res = await client.query(sql, params);
    await client.query('commit');
    return res;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Run as the database owner (migrations/seed role), committed. */
export async function sql(text: string, params: unknown[] = []) {
  return getPool().query(text, params);
}

export function uniq(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

/** Create an auth user the way GoTrue would (insert into auth.users fires the profile trigger). */
export async function createAuthUser(opts: {
  email?: string;
  appMeta?: Record<string, unknown>;
  userMeta?: Record<string, unknown>;
}): Promise<string> {
  const id = randomUUID();
  await sql(
    `insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data)
     values ($1, $2, 'authenticated', 'authenticated', $3, $4)`,
    [id, opts.email ?? `${uniq('user')}@test.local`, opts.appMeta ?? {}, opts.userMeta ?? {}],
  );
  return id;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
