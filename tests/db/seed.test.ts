/**
 * Seed import (P1 step 6): content from the repo lands correctly, re-runs are idempotent, and a
 * re-run never overwrites admin edits unless --overwrite is used. B-13, C-12.
 */
import { beforeAll, expect, it } from 'vitest';
import { buildSeedPlan } from '../../scripts/lib/seed-plan';
import { PgSeedWriter, applySeedPlan } from '../../scripts/lib/seed-apply';
import { buildSeedSql } from '../../scripts/lib/seed-sql';
import { ANON, describeDb, getPool, sql, tryAs } from './support/db';

const plan = buildSeedPlan();

async function seed(overwrite = false) {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await applySeedPlan(plan, new PgSeedWriter(client), overwrite);
    await client.query('commit');
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
}

async function counts() {
  const res = await sql(`
    select
      (select count(*)::int from posts where slug = any($1)) as posts,
      (select count(*)::int from courses where slug = any($2)) as courses,
      (select count(*)::int from post_categories pc join posts p on p.id = pc.post_id where p.slug = any($1)) as post_categories,
      (select count(*)::int from course_trainers ct join courses c on c.id = ct.course_id where c.slug = any($2)) as course_trainers,
      (select count(*)::int from site_settings where key = any($3)) as settings`,
    [plan.posts.map((p) => p.slug), plan.courses.map((c) => c.slug), plan.settings.map((s) => s.key)],
  );
  return res.rows[0];
}

describeDb('seed import', () => {
  beforeAll(async () => {
    await seed();
  });

  it('imports the 4 legacy posts, the full course catalogue, trainers and settings', async () => {
    expect(plan.posts).toHaveLength(4);
    expect(await counts()).toEqual({
      posts: 4,
      courses: plan.courses.length,
      post_categories: 4,
      course_trainers: plan.courses.filter((c) => c.trainer_slugs.length > 0).length,
      settings: plan.settings.length,
    });
  });

  it('keeps every legacy slug live for anon with its original date (B-13)', async () => {
    const out = await tryAs(ANON, `select slug, published_at from posts where slug = any($1) order by slug`, [
      plan.posts.map((p) => p.slug),
    ]);
    expect(out.rows.map((r) => r.slug)).toEqual(plan.posts.map((p) => p.slug).sort());
    const laser = out.rows.find((r) => r.slug === 'understanding-laser-hair-removal-safety-skin-types');
    expect((laser!.published_at as Date).toISOString()).toBe('2025-05-09T20:00:00.000Z');
  });

  it('stores sanitised HTML converted from the legacy format', async () => {
    const res = await sql(`select content_html from posts where slug = 'understanding-laser-hair-removal-safety-skin-types'`);
    const html: string = res.rows[0].content_html;
    expect(html).toContain('<h2>How Laser Hair Removal Works</h2>');
    expect(html).toContain('<strong>');
    expect(html).not.toMatch(/<script|on\w+=|\*\*/);
  });

  it('imports courses as drafts that anon cannot see (C-12)', async () => {
    const res = await sql(`select count(*)::int as n from courses where slug = any($1) and status <> 'draft'`, [
      plan.courses.map((c) => c.slug),
    ]);
    expect(res.rows[0].n).toBe(0);
    const anon = await tryAs(ANON, `select count(*)::int as n from courses where slug = any($1)`, [plan.courses.map((c) => c.slug)]);
    expect(anon.rows[0].n).toBe(0);
  });

  it('preserves course fields, order and category grouping', async () => {
    const res = await sql(
      `select slug, category, duration, sort_order, pill_label, availability, title_ar, hero_image_url, hero_image_alt
         from courses where slug = 'facial-skin-care-treatments'`,
    );
    expect(res.rows[0]).toMatchObject({
      category: 'Facial & Skin Aesthetics',
      duration: '100 Hours',
      sort_order: 10,
      pill_label: 'Facial Care',
      availability: 'Open for Enquiry',
      hero_image_url: '/academy-images/polished-al-novelle-training-centre-interior.png',
    });
    expect(res.rows[0].title_ar).toBeTruthy();
    expect(res.rows[0].hero_image_alt).toBeTruthy();
  });

  it('is idempotent: running again changes nothing', async () => {
    const before = await counts();
    await seed();
    await seed();
    expect(await counts()).toEqual(before);
  });

  it('never overwrites admin edits unless --overwrite is used', async () => {
    await sql(`update posts set title = 'Edited by admin' where slug = 'skin-science-foundations-for-aesthetic-practice'`);
    await sql(`update courses set status = 'published' where slug = 'nail-technology'`);
    await seed();
    const title = await sql(`select title from posts where slug = 'skin-science-foundations-for-aesthetic-practice'`);
    expect(title.rows[0].title).toBe('Edited by admin');
    const status = await sql(`select status from courses where slug = 'nail-technology'`);
    expect(status.rows[0].status).toBe('published');

    await seed(true);
    const restored = await sql(`select title from posts where slug = 'skin-science-foundations-for-aesthetic-practice'`);
    expect(restored.rows[0].title).not.toBe('Edited by admin');
    await sql(`update courses set status = 'draft' where slug = 'nail-technology'`);
  });

  it('seeds settings that pass the settings schema', async () => {
    const res = await sql(`select key, value from site_settings where key = any($1)`, [plan.settings.map((s) => s.key)]);
    const byKey = Object.fromEntries(res.rows.map((r) => [r.key, r.value]));
    expect(byKey['contact.whatsapp']).toBe('971507629543');
    expect(byKey['business.info']).toMatchObject({ legalName: 'Al Novelle Advanced Aesthetic Training LLC', addressConfirmed: false });
  });

  it('the SQL seed (db:seed:sql) writes exactly the same rows as the pg writer', async () => {
    const snapshot = async (q: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>) => {
      const slugs = [plan.posts.map((p) => p.slug), plan.courses.map((c) => c.slug), plan.settings.map((s) => s.key)];
      const posts = await q(
        `select p.slug, p.title, p.excerpt, p.content_html, p.status, p.published_at, p.created_at, a.slug as author,
                (select array_agg(c.slug order by c.slug) from post_categories pc join categories c on c.id = pc.category_id where pc.post_id = p.id) as cats
           from posts p left join authors a on a.id = p.author_id where p.slug = any($1) order by p.slug`,
        [slugs[0]],
      );
      const courses = await q(
        `select c.slug, c.title, c.title_ar, c.category, c.sort_order, c.status, c.overview_html,
                (select array_agg(t.slug order by ct.position) from course_trainers ct join trainers t on t.id = ct.trainer_id where ct.course_id = c.id) as trainers
           from courses c where c.slug = any($1) order by c.slug`,
        [slugs[1]],
      );
      const settings = await q(`select key, value from site_settings where key = any($1) order by key`, [slugs[2]]);
      return { posts: posts.rows, courses: courses.rows, settings: settings.rows };
    };

    const client = await getPool().connect();
    try {
      await client.query('begin');
      const q = (text: string, params?: unknown[]) => client.query(text, params);
      // Start from the state the pg writer produces, minus the admin-edit test's leftovers.
      await q(`delete from posts where slug = any($1)`, [plan.posts.map((p) => p.slug)]);
      await q(`delete from courses where slug = any($1)`, [plan.courses.map((c) => c.slug)]);
      await q(`delete from site_settings where key = any($1)`, [plan.settings.map((s) => s.key)]);
      await applySeedPlan(plan, new PgSeedWriter(client), false);
      const viaPg = await snapshot(q);

      await q(`delete from posts where slug = any($1)`, [plan.posts.map((p) => p.slug)]);
      await q(`delete from courses where slug = any($1)`, [plan.courses.map((c) => c.slug)]);
      await q(`delete from site_settings where key = any($1)`, [plan.settings.map((s) => s.key)]);
      // Strip the script's own begin/commit: we are already inside a transaction.
      const body = buildSeedSql(plan).replace(/^begin;\n/, '').replace(/commit;\n$/, '');
      await q(body);
      const viaSql = await snapshot(q);
      expect(viaSql).toEqual(viaPg);

      // Re-running the SQL is a no-op.
      await q(body);
      expect(await snapshot(q)).toEqual(viaSql);
    } finally {
      await client.query('rollback');
      client.release();
    }
  });
});
