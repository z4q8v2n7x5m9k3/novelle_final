/**
 * Course CMS e2e helpers (C-xx). Everything the suites create is named with the e2e slug prefix
 * (courses, trainers) and removed by cleanupCourseFixtures(), including leftovers of an aborted
 * earlier run. Real courses are only read, with one exception: the publish-lifecycle slot swap
 * below, which unpublishes one real course and restores it exactly. Uses the service role from .env.local.
 */
import fs from 'node:fs';
import path from 'node:path';
import { serviceClient } from './e2e-users';
import { E2E_SLUG_PREFIX } from './blog';

export const MAX_PUBLISHED = 16;

export function coursePayload(slug: string, extra: Record<string, unknown> = {}) {
  return { title: `E2E ${slug}`, slug, status: 'draft', ...extra };
}

/** Published course count (real + test). */
export async function publishedCount(): Promise<number> {
  const { count, error } = await serviceClient().from('courses').select('id', { count: 'exact', head: true }).eq('status', 'published');
  if (error) throw new Error(`count published courses: ${error.message}`);
  return count ?? 0;
}

/** A published course that is not a test fixture (read-only use). */
export async function realPublishedCourse(): Promise<{ id: string; slug: string; title: string }> {
  const { data, error } = await serviceClient()
    .from('courses')
    .select('id, slug, title')
    .eq('status', 'published')
    .not('slug', 'like', `${E2E_SLUG_PREFIX}%`)
    .order('sort_order')
    .limit(1)
    .single();
  if (error || !data) throw new Error(`no real published course: ${error?.message}`);
  return data;
}

/**
 * Deletes e2e courses (children cascade), their slug history and e2e trainers. With `run`, only
 * that run's fixtures; without it, every leftover (global setup and teardown).
 */
export async function cleanupCourseFixtures(run?: string): Promise<void> {
  const db = serviceClient();
  const like = run ? `${E2E_SLUG_PREFIX}${run}-%` : `${E2E_SLUG_PREFIX}%`;
  await db.from('courses').delete().like('slug', like);
  await db.from('slug_history').delete().eq('entity_type', 'course').like('old_slug', like);
  await db.from('trainers').delete().like('slug', like);
}

// ---------------------------------------------------------------------------------------------
// Slot swap for the publish-lifecycle test (DECISIONS #79).
// With all 16 slots taken, the lifecycle test briefly unpublishes ONE real course (the last
// published one in listing order) and restores it exactly afterwards. Global setup takes the
// snapshot (and first restores any swap left by an aborted run); the test unpublishes; the test's
// finally block and global teardown restore. A failed restore throws and prints the exact SQL.
// ---------------------------------------------------------------------------------------------

const SWAP_FILE = path.resolve(__dirname, '..', '..', '..', 'node_modules', '.cache', 'novelle-e2e', 'course-swap.json');
const CHILD_TABLES = ['course_modules', 'course_faqs', 'course_batches', 'course_trainers'] as const;

type CourseRow = Record<string, unknown> & { id: string; slug: string; title: string; status: string; published_at: string | null; sort_order: number; updated_at: string; updated_by: string | null };
export type SwapSnapshot = { row: CourseRow; children: Record<string, unknown[]>; slugHistory: unknown[]; swapped: boolean };

async function readCourse(id: string): Promise<{ row: CourseRow; children: Record<string, unknown[]>; slugHistory: unknown[] }> {
  const db = serviceClient();
  const { data: row, error } = await db.from('courses').select('*').eq('id', id).single();
  if (error || !row) throw new Error(`read course ${id}: ${error?.message}`);
  const children: Record<string, unknown[]> = {};
  for (const table of CHILD_TABLES) {
    const { data, error: e } = await db.from(table).select('*').eq('course_id', id).order('position');
    if (e) throw new Error(`read ${table}: ${e.message}`);
    children[table] = data ?? [];
  }
  const { data: slugHistory, error: he } = await db.from('slug_history').select('*').eq('entity_type', 'course').eq('entity_id', id).order('old_slug');
  if (he) throw new Error(`read slug_history: ${he.message}`);
  return { row: row as CourseRow, children, slugHistory: slugHistory ?? [] };
}

export function readSwap(): SwapSnapshot | null {
  return fs.existsSync(SWAP_FILE) ? (JSON.parse(fs.readFileSync(SWAP_FILE, 'utf8')) as SwapSnapshot) : null;
}

function writeSwap(s: SwapSnapshot | null) {
  if (!s) {
    fs.rmSync(SWAP_FILE, { force: true });
    return;
  }
  fs.mkdirSync(path.dirname(SWAP_FILE), { recursive: true });
  fs.writeFileSync(SWAP_FILE, JSON.stringify(s, null, 2));
}

const lit = (v: unknown) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);

/** The SQL that restores the snapshot by hand (SQL editor runs as postgres, which migration 0910 trusts with updated_at). */
export function restoreSql(row: CourseRow): string {
  return (
    `update public.courses set status = ${lit(row.status)}, published_at = ${lit(row.published_at)}, ` +
    `sort_order = ${row.sort_order}, updated_by = ${lit(row.updated_by)}, updated_at = ${lit(row.updated_at)} ` +
    `where id = ${lit(row.id)};`
  );
}

/** Global setup: restore an aborted run's swap, then snapshot the course to swap (only when the cap is full). */
export async function prepareSwap(): Promise<void> {
  await restoreSwappedCourse();
  writeSwap(null);
  if ((await publishedCount()) < MAX_PUBLISHED) return; // a free slot: nothing to swap
  const { data, error } = await serviceClient()
    .from('courses')
    .select('id')
    .eq('status', 'published')
    .not('slug', 'like', `${E2E_SLUG_PREFIX}%`)
    .order('sort_order', { ascending: false })
    .limit(1)
    .single();
  if (error || !data) throw new Error(`pick swap course: ${error?.message}`);
  writeSwap({ ...(await readCourse(data.id)), swapped: false });
}

/** Unpublish the snapshotted course (service role, so updated_by is not touched). Refuses if it changed since the snapshot. */
export async function unpublishSwapCourse(): Promise<SwapSnapshot> {
  const snap = readSwap();
  if (!snap) throw new Error('no swap snapshot: global setup did not prepare one');
  const now = await readCourse(snap.row.id);
  if (JSON.stringify(now) !== JSON.stringify({ row: snap.row, children: snap.children, slugHistory: snap.slugHistory })) {
    throw new Error(`course ${snap.row.slug} changed since the snapshot; refusing to swap it`);
  }
  writeSwap({ ...snap, swapped: true }); // before the write, so a crash mid-update is still restored
  const { error } = await serviceClient().from('courses').update({ status: 'draft' }).eq('id', snap.row.id).eq('status', 'published');
  if (error) throw new Error(`unpublish ${snap.row.slug}: ${error.message}`);
  return snap;
}

/**
 * Restore the swapped course exactly (status, published_at, sort_order, updated_by, updated_at) and
 * check that the course, its children and its slug history are identical to the snapshot. Safe to
 * call when nothing is swapped. Throws with the restore SQL if anything differs.
 */
export async function restoreSwappedCourse(): Promise<{ restored: boolean; row?: CourseRow }> {
  const snap = readSwap();
  if (!snap?.swapped) return { restored: false };
  const { row } = snap;
  const fail = (why: string) =>
    new Error(
      `\n\n!!! E2E COURSE RESTORE FAILED for "${row.slug}": ${why}\n` +
        `!!! The real course may still be unpublished. Run this in the Supabase SQL editor:\n\n${restoreSql(row)}\n\n` +
        `!!! Snapshot kept at ${SWAP_FILE}\n`,
    );
  try {
    const { error } = await serviceClient()
      .from('courses')
      .update({ status: row.status, published_at: row.published_at, sort_order: row.sort_order, updated_by: row.updated_by, updated_at: row.updated_at })
      .eq('id', row.id);
    if (error) throw fail(error.message);
    const now = await readCourse(row.id);
    if (JSON.stringify(now) !== JSON.stringify({ row: snap.row, children: snap.children, slugHistory: snap.slugHistory })) {
      throw fail(`the restored row differs from the snapshot:\n${JSON.stringify(now.row)}\nexpected:\n${JSON.stringify(row)}`);
    }
  } catch (e) {
    const err = e instanceof Error && e.message.includes('RESTORE FAILED') ? e : fail(String(e));
    process.stderr.write(err.message);
    throw err;
  }
  writeSwap({ ...snap, swapped: false });
  return { restored: true, row };
}

/** Global teardown: restore if needed, then forget the snapshot. */
export async function finishSwap(): Promise<void> {
  await restoreSwappedCourse();
  writeSwap(null);
}
