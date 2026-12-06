/**
 * npx tsx scripts/publish-interim-courses.ts [--apply]
 *
 * P4 STEP 1 (C-11, C-12): before /courses reads the database, publish the courses the live site
 * shows today, so the public listing stays the same. The pre-CMS /courses page showed the whole
 * catalogue (scripts/seed-data/courses.ts) in file order under "All Programmes". The cap is 16,
 * so the first 16 in that order are published and any later one stays a draft ("needs client
 * confirmation", DECISIONS #68).
 *
 * Safety:
 *  - Only rows whose slug is in the catalogue are touched; nothing is inserted or deleted.
 *  - sort_order and category must still equal the seeded values (catalogue position × 10 and the
 *    catalogue category). A row that differs was edited in the admin and is reported, not changed.
 *  - A held-back course that is already published is reported, never unpublished.
 *  - Already-published rows are left as they are, so a second run changes nothing (idempotent).
 *  - The database trigger courses_publish_limit still rejects a 17th published course.
 * Dry run by default; --apply writes. Prints slugs and outcomes only, never keys.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { COURSE_CATALOGUE } from './seed-data/courses';
import { MAX_PUBLISHED_COURSES } from '../src/lib/validation/course';

const envFile = path.resolve(__dirname, '..', '.env.local');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

export type InterimPlan = { publish: { slug: string; sort_order: number; category: string }[]; hold: string[] };

/** Display order of the pre-CMS listing = catalogue order; seed sort_order = (index + 1) × 10. */
export function interimPlan(limit = MAX_PUBLISHED_COURSES): InterimPlan {
  const ordered = COURSE_CATALOGUE.map((c, i) => ({ slug: c.id, sort_order: (i + 1) * 10, category: c.category }));
  return { publish: ordered.slice(0, limit), hold: ordered.slice(limit).map((c) => c.slug) };
}

async function main() {
  const apply = process.argv.includes('--apply');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (in .env.local).');
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const plan = interimPlan();

  const slugs = [...plan.publish.map((p) => p.slug), ...plan.hold];
  const { data, error } = await db.from('courses').select('id, slug, status, sort_order, category').in('slug', slugs);
  if (error) throw new Error(`read courses: ${error.message}`);
  const bySlug = new Map((data ?? []).map((r) => [r.slug, r]));

  const { count: publishedNow, error: countError } = await db.from('courses').select('id', { count: 'exact', head: true }).eq('status', 'published');
  if (countError) throw new Error(`count: ${countError.message}`);
  let published = publishedNow ?? 0;
  process.stdout.write(`Published now: ${published} of ${MAX_PUBLISHED_COURSES}${apply ? '' : ' (dry run)'}\n`);

  for (const want of plan.publish) {
    const row = bySlug.get(want.slug);
    if (!row) {
      process.stdout.write(`  ${want.slug}: missing in the database, skipped\n`);
      continue;
    }
    if (row.status === 'published') {
      process.stdout.write(`  ${want.slug}: already published\n`);
      continue;
    }
    if (row.sort_order !== want.sort_order || row.category !== want.category) {
      process.stdout.write(`  ${want.slug}: sort order or category edited since seeding, left as draft\n`);
      continue;
    }
    if (published >= MAX_PUBLISHED_COURSES) {
      process.stdout.write(`  ${want.slug}: cap reached, left as draft\n`);
      continue;
    }
    if (!apply) {
      process.stdout.write(`  ${want.slug}: would publish (position ${want.sort_order})\n`);
      published++;
      continue;
    }
    const res = await db
      .from('courses')
      .update({ status: 'published' })
      .eq('id', row.id)
      .eq('status', 'draft')
      .eq('sort_order', want.sort_order)
      .select('id');
    if (res.error) throw new Error(`publish ${want.slug}: ${res.error.message}`);
    if (res.data?.length) published++;
    process.stdout.write(`  ${want.slug}: ${res.data?.length ? 'published' : 'changed concurrently, left unchanged'}\n`);
  }

  for (const slug of plan.hold) {
    const row = bySlug.get(slug);
    const note = !row ? 'missing in the database' : row.status === 'published' ? 'ALREADY PUBLISHED (left as is)' : 'kept as draft';
    process.stdout.write(`  ${slug}: held back, needs client confirmation, ${note}\n`);
  }
  process.stdout.write(`Published after run: ${published} of ${MAX_PUBLISHED_COURSES}\n`);
}

if (require.main === module) {
  main().catch((err) => {
    process.stderr.write(`Failed: ${(err as Error).message}\n`);
    process.exit(1);
  });
}
