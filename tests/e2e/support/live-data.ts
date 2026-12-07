/**
 * Live-data guard (D-06, DECISIONS #106). The e2e suites share the project in .env.local, so global
 * setup snapshots every table, the real accounts and the media bucket; global teardown restores the
 * settings the suites changed and then fails the run unless everything is identical again.
 * Rows somebody else changes during a run are reported, never overwritten.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { isE2EEmail, serviceClient } from './e2e-users';

const FILE = path.resolve(__dirname, '..', '..', '..', 'node_modules', '.cache', 'novelle-e2e', 'live-data.json');

const TABLES = [
  'posts', 'post_categories', 'post_tags', 'authors', 'categories', 'tags', 'trainers', 'courses',
  'course_modules', 'course_faqs', 'course_batches', 'course_trainers', 'media_assets',
  'slug_history', 'site_settings', 'profiles',
] as const;

type Row = Record<string, unknown>;
export type LiveData = Record<string, Row[]>;

const canonical = (row: Row) => JSON.stringify(Object.fromEntries(Object.entries(row).sort(([a], [b]) => (a < b ? -1 : 1))));

async function listUsers() {
  const { data, error } = await serviceClient().auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw new Error(`live data: listUsers: ${error.message}`);
  return data.users;
}

async function listFiles(prefix = ''): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await serviceClient().storage.from('media').list(prefix, { limit: 1000, offset });
    if (error) throw new Error(`live data: storage: ${error.message}`);
    for (const f of data) {
      const name = prefix ? `${prefix}/${f.name}` : f.name;
      if (f.id === null) out.push(...(await listFiles(name)));
      else out.push(name);
    }
    if (data.length < 1000) return out;
  }
}

/** Everything the suites must leave as they found it. e2e accounts are not part of it. */
export async function readLiveData(): Promise<LiveData> {
  const db = serviceClient();
  const users = await listUsers();
  const testIds = new Set(users.filter((u) => isE2EEmail(u.email)).map((u) => u.id));
  const out: LiveData = {};
  for (const table of TABLES) {
    const rows: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from(table).select('*').range(from, from + 999);
      if (error) throw new Error(`live data: ${table}: ${error.message}`);
      rows.push(...data);
      if (data.length < 1000) break;
    }
    out[table] = rows.filter((r) => table !== 'profiles' || !testIds.has(r.id as string));
  }
  out['auth.users'] = users
    .filter((u) => !testIds.has(u.id))
    .map((u) => ({ id: u.id, email: u.email, role: u.app_metadata?.role ?? null, created_at: u.created_at, factors: u.factors?.length ?? 0 }));
  out['storage.media'] = (await listFiles()).map((name) => ({ name }));
  for (const key of Object.keys(out)) out[key].sort((a, b) => (canonical(a) < canonical(b) ? -1 : 1));
  return out;
}

/** Table-by-table differences, naming rows and columns but never values. Empty when identical. */
export function diffLiveData(before: LiveData, after: LiveData): string[] {
  const id = (r: Row) => String(r.slug ?? r.key ?? r.name ?? r.id ?? Object.entries(r).filter(([k]) => k.endsWith('_id')).map(([, v]) => v).join('/'));
  const identity = (r: Row) => String(r.id ?? r.key ?? (r.name && !r.post_id ? r.name : canonical(r)));
  const out: string[] = [];
  for (const table of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = new Map((before[table] ?? []).map((r) => [identity(r), r]));
    const b = new Map((after[table] ?? []).map((r) => [identity(r), r]));
    for (const [k, row] of a) {
      const now = b.get(k);
      if (!now) out.push(`${table}: "${id(row)}" is missing`);
      else if (!isDeepStrictEqual(row, now)) {
        const cols = [...new Set([...Object.keys(row), ...Object.keys(now)])].filter((c) => !isDeepStrictEqual(row[c], now[c]));
        out.push(`${table}: "${id(row)}" changed (${cols.join(', ')})`);
      }
    }
    for (const [k, row] of b) if (!a.has(k)) out.push(`${table}: "${id(row)}" was added`);
  }
  return out;
}

const readFile = (): LiveData | null => (fs.existsSync(FILE) ? (JSON.parse(fs.readFileSync(FILE, 'utf8')) as LiveData) : null);

/**
 * Puts back, exactly (value, updated_at, updated_by), every setting last saved by a test account.
 * Must run before the test accounts are deleted: deleting one clears updated_by.
 */
export async function restoreSettings(): Promise<void> {
  const before = readFile();
  if (!before) return;
  const db = serviceClient();
  const testIds = (await listUsers()).filter((u) => isE2EEmail(u.email)).map((u) => u.id);
  if (testIds.length === 0) return;
  const { data, error } = await db.from('site_settings').select('key').in('updated_by', testIds);
  if (error) throw new Error(`live data: read settings: ${error.message}`);
  for (const { key } of data) {
    const row = before.site_settings.find((r) => r.key === key);
    if (!row) continue; // reported by the final check
    const { error: e } = await db
      .from('site_settings')
      .update({ value: row.value, updated_at: row.updated_at, updated_by: row.updated_by })
      .eq('key', key);
    if (e) throw new Error(`live data: restore ${key}: ${e.message}`);
  }
}

/** Global setup, after leftovers are cleaned up. */
export async function snapshotLiveData(): Promise<void> {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(await readLiveData()), { mode: 0o600 });
}

/** Global teardown, after everything is restored: throws unless live data equals the snapshot. */
export async function assertLiveDataUnchanged(): Promise<void> {
  const before = readFile();
  if (!before) throw new Error('live data: no snapshot to compare with');
  const problems = diffLiveData(before, await readLiveData());
  if (problems.length > 0) {
    throw new Error(`\n!!! LIVE DATA CHANGED DURING THE RUN (snapshot kept at ${FILE}):\n - ${problems.join('\n - ')}\n`);
  }
  fs.rmSync(FILE, { force: true });
  process.stdout.write('[e2e] live data is identical to the pre-run snapshot\n');
}
