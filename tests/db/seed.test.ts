/**
 * Seed import (P1 step 6): content from the repo lands correctly, re-runs are idempotent, and a
 * re-run never overwrites admin edits unless --overwrite is used. B-13, C-12.
 */
import { beforeAll, expect, it } from 'vitest';
import { buildSeedPlan } from '../../scripts/lib/seed-plan';
import { PgSeedWriter, applySeedPlan } from '../../scripts/lib/seed-apply';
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
});
