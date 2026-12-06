/**
 * npx tsx scripts/fix-legacy-italics.ts [--apply]
 *
 * P4 STEP 0: the P3 seed left *single-asterisk* italics as literal asterisks in the legacy posts.
 * For each post in data/blogs.json this compares the stored content_html with what the P3 seed
 * wrote (same converter, italics off). Only a row that still matches exactly, so nobody has edited
 * it since seeding, is updated to the new output (italics on). Edited rows are reported and left
 * alone. Dry run by default; --apply writes. Idempotent: a fixed row no longer matches the P3
 * output, so a second run changes nothing.
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment or .env.local.
 * Prints slugs and outcomes only, never keys.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { sanitizeHtml } from '../src/lib/sanitize';
import { legacyMarkdownToHtml } from './lib/legacy-markdown';

const envFile = path.resolve(__dirname, '..', '.env.local');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

type LegacyBlog = { slug: string; content: string };

export function plannedFix(content: string): { before: string; after: string } {
  return {
    before: sanitizeHtml(legacyMarkdownToHtml(content, { italics: false })),
    after: sanitizeHtml(legacyMarkdownToHtml(content)),
  };
}

async function main() {
  const apply = process.argv.includes('--apply');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (in .env.local).');
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const blogs = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'data', 'blogs.json'), 'utf-8')) as LegacyBlog[];

  for (const b of blogs) {
    const { before, after } = plannedFix(b.content);
    if (before === after) {
      process.stdout.write(`  ${b.slug}: no italics, nothing to do\n`);
      continue;
    }
    const { data, error } = await db.from('posts').select('id, content_html').eq('slug', b.slug).maybeSingle();
    if (error) throw new Error(`read ${b.slug}: ${error.message}`);
    if (!data) {
      process.stdout.write(`  ${b.slug}: not in the database, skipped\n`);
    } else if (data.content_html === after) {
      process.stdout.write(`  ${b.slug}: already fixed\n`);
    } else if (data.content_html !== before) {
      process.stdout.write(`  ${b.slug}: edited since seeding, left unchanged\n`);
    } else if (!apply) {
      process.stdout.write(`  ${b.slug}: unchanged since seeding, would fix (dry run)\n`);
    } else {
      // The content_html guard makes the write a no-op if someone saved in the meantime.
      const res = await db.from('posts').update({ content_html: after }).eq('id', data.id).eq('content_html', before).select('id');
      if (res.error) throw new Error(`update ${b.slug}: ${res.error.message}`);
      process.stdout.write(`  ${b.slug}: ${res.data?.length ? 'fixed' : 'changed concurrently, left unchanged'}\n`);
    }
  }
}

if (require.main === module) {
  main().catch((err) => {
    process.stderr.write(`Failed: ${(err as Error).message}\n`);
    process.exit(1);
  });
}
