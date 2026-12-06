import pg from 'pg';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SeedPlan } from './seed-plan';

/** Writes rows keyed by a unique column; returns key -> id. */
export interface SeedWriter {
  upsert(table: string, rows: Record<string, unknown>[], conflict: string, overwrite: boolean): Promise<Map<string, string>>;
  link(table: string, rows: Record<string, unknown>[], conflict: string[]): Promise<void>;
}

export type SeedSummary = Record<string, { planned: number }>;

export async function applySeedPlan(plan: SeedPlan, writer: SeedWriter, overwrite = false): Promise<SeedSummary> {
  const authorIds = await writer.upsert('authors', plan.authors, 'slug', overwrite);
  const categoryIds = await writer.upsert('categories', plan.categories, 'slug', overwrite);
  const trainerIds = await writer.upsert('trainers', plan.trainers, 'slug', overwrite);

  const postIds = await writer.upsert(
    'posts',
    plan.posts.map(({ author_slug, category_slugs: _c, ...p }) => ({ ...p, author_id: authorIds.get(author_slug) ?? null })),
    'slug',
    overwrite,
  );
  await writer.link(
    'post_categories',
    plan.posts.flatMap((p) =>
      p.category_slugs.map((c) => ({ post_id: postIds.get(p.slug), category_id: categoryIds.get(c) })),
    ),
    ['post_id', 'category_id'],
  );

  const courseIds = await writer.upsert(
    'courses',
    plan.courses.map(({ trainer_slugs: _t, ...c }) => c),
    'slug',
    overwrite,
  );
  await writer.link(
    'course_trainers',
    plan.courses.flatMap((c) =>
      c.trainer_slugs.map((t, position) => ({ course_id: courseIds.get(c.slug), trainer_id: trainerIds.get(t), position })),
    ),
    ['course_id', 'trainer_id'],
  );

  await writer.upsert('site_settings', plan.settings, 'key', overwrite);

  return {
    authors: { planned: plan.authors.length },
    categories: { planned: plan.categories.length },
    trainers: { planned: plan.trainers.length },
    posts: { planned: plan.posts.length },
    courses: { planned: plan.courses.length },
    site_settings: { planned: plan.settings.length },
  };
}

const IDENT = /^[a-z_][a-z0-9_]*$/;
function ident(name: string) {
  if (!IDENT.test(name)) throw new Error(`Unsafe identifier: ${name}`);
  return `"${name}"`;
}

/** jsonb columns must always be JSON-encoded (a bare string is not valid JSON). */
const JSON_COLUMNS: Record<string, string[]> = { site_settings: ['value'] };

/** Direct Postgres writer (local Supabase DB, cloud connection string, embedded test DB). */
export class PgSeedWriter implements SeedWriter {
  constructor(private client: pg.ClientBase) {}

  async upsert(table: string, rows: Record<string, unknown>[], conflict: string, overwrite: boolean) {
    const ids = new Map<string, string>();
    if (rows.length === 0) return ids;
    const cols = Object.keys(rows[0]);
    for (const row of rows) {
      const jsonCols = JSON_COLUMNS[table] ?? [];
      const values = cols.map((c) => {
        const v = row[c];
        if (jsonCols.includes(c)) return JSON.stringify(v);
        return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
      });
      const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
      const updates = cols.filter((c) => c !== conflict).map((c) => `${ident(c)} = excluded.${ident(c)}`);
      const onConflict =
        overwrite && updates.length
          ? `on conflict (${ident(conflict)}) do update set ${updates.join(', ')}`
          : `on conflict (${ident(conflict)}) do nothing`;
      await this.client.query(
        `insert into public.${ident(table)} (${cols.map(ident).join(', ')}) values (${placeholders}) ${onConflict}`,
        values,
      );
    }
    const keys = rows.map((r) => String(r[conflict]));
    const idCol = table === 'site_settings' ? 'key' : 'id';
    const res = await this.client.query(
      `select ${ident(idCol)}::text as id, ${ident(conflict)}::text as key from public.${ident(table)} where ${ident(conflict)}::text = any($1)`,
      [keys],
    );
    for (const r of res.rows as { id: string; key: string }[]) ids.set(r.key, r.id);
    return ids;
  }

  async link(table: string, rows: Record<string, unknown>[], conflict: string[]) {
    for (const row of rows) {
      const cols = Object.keys(row);
      if (cols.some((c) => row[c] === undefined)) throw new Error(`Unresolved reference in ${table}: ${JSON.stringify(row)}`);
      await this.client.query(
        `insert into public.${ident(table)} (${cols.map(ident).join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})
         on conflict (${conflict.map(ident).join(', ')}) do nothing`,
        cols.map((c) => row[c]),
      );
    }
  }
}

/** Service-role supabase-js writer (cloud project via REST; bypasses RLS). */
export class SupabaseSeedWriter implements SeedWriter {
  // Untyped client on purpose: the writer is table-generic and rows are validated by seed-plan.
  constructor(private client: SupabaseClient) {}

  async upsert(table: string, rows: Record<string, unknown>[], conflict: string, overwrite: boolean) {
    const ids = new Map<string, string>();
    if (rows.length === 0) return ids;
    const { error } = await this.client.from(table).upsert(rows, { onConflict: conflict, ignoreDuplicates: !overwrite });
    if (error) throw new Error(`${table}: ${error.message}`);
    const idCol = table === 'site_settings' ? 'key' : 'id';
    const { data, error: selErr } = await this.client
      .from(table)
      .select(`${idCol}, ${conflict}`)
      .in(conflict, rows.map((r) => String(r[conflict])));
    if (selErr) throw new Error(`${table}: ${selErr.message}`);
    for (const r of (data ?? []) as unknown as Record<string, string>[]) ids.set(r[conflict], r[idCol]);
    return ids;
  }

  async link(table: string, rows: Record<string, unknown>[], conflict: string[]) {
    if (rows.length === 0) return;
    if (rows.some((r) => Object.values(r).some((v) => v === undefined))) throw new Error(`Unresolved reference in ${table}`);
    const { error } = await this.client.from(table).upsert(rows, { onConflict: conflict.join(','), ignoreDuplicates: true });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}
