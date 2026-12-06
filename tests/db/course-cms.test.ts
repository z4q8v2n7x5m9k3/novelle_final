/**
 * save_course(), reorder_courses() and the reorder-aware updated_at from migration 0900
 * (C-02..C-11). Local databases only (see global-setup): these tests publish and unpublish.
 */
import { beforeAll, expect, it } from 'vitest';
import { ANON, SERVICE, createAuthUser, describeDb, runAs, sql, tryAs, uniq, user } from './support/db';

let editorId = '';
let trainerA = '';
let trainerB = '';

beforeAll(async () => {
  editorId = await createAuthUser({ appMeta: { role: 'content_editor' } });
  trainerA = (await sql(`insert into trainers (name, slug) values ('Trainer A', $1) returning id`, [uniq('tr-a')])).rows[0].id;
  trainerB = (await sql(`insert into trainers (name, slug) values ('Trainer B', $1) returning id`, [uniq('tr-b')])).rows[0].id;
});

const SAVE =
  'select id, slug, status, updated_at::text as updated_at from save_course($1, $2::timestamptz, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, $7::uuid[])';
/** node-pg sends JS arrays as Postgres arrays, so the jsonb arguments go as JSON text. */
const args = (p: unknown[]) => p.map((v, i) => (i >= 2 && i <= 5 ? JSON.stringify(v) : v));
const save = (actor: Parameters<typeof runAs>[0], p: unknown[]) => runAs(actor, SAVE, args(p));
const trySave = (actor: Parameters<typeof tryAs>[0], p: unknown[]) => tryAs(actor, SAVE, args(p));
const course = (slug: string, extra: Record<string, unknown> = {}) => ({ title: 'Course', slug, overview_html: '<p>Hi</p>', status: 'draft', ...extra });
const modules = (...titles: string[]) => titles.map((title) => ({ title, description_html: `<p>${title}</p>` }));
const faqs = [{ question: 'Q1?', answer_html: '<p>A1</p>' }];
const batches = [
  { label: 'March', start_date: '2027-03-01', end_date: '2027-04-01', schedule_note: 'Weekdays' },
  { label: 'June', start_date: '2027-06-01', end_date: null, schedule_note: null },
];

async function children(id: string) {
  const r = await sql(
    `select (select array_agg(title order by position) from course_modules where course_id = $1) as modules,
            (select array_agg(position order by position) from course_modules where course_id = $1) as positions,
            (select count(*) from course_faqs where course_id = $1)::int as faqs,
            (select count(*) from course_batches where course_id = $1)::int as batches,
            (select array_agg(trainer_id order by position) from course_trainers where course_id = $1) as trainers`,
    [id],
  );
  return r.rows[0];
}

describeDb('save_course (C-02..C-07, C-09)', () => {
  it('creates a course with modules, FAQs, batches and ordered trainers in one call', async () => {
    const res = await save(user(editorId), [null, null, course(uniq('sc')), modules('M1', 'M2', 'M3'), faqs, batches, [trainerB, trainerA, trainerB]]);
    const id = res.rows[0].id as string;
    expect(await children(id)).toEqual({ modules: ['M1', 'M2', 'M3'], positions: [0, 1, 2], faqs: 1, batches: 2, trainers: [trainerB, trainerA] });
    const row = (await sql('select created_by, updated_by, sort_order from courses where id = $1', [id])).rows[0];
    expect(row.created_by).toBe(editorId);
    expect(row.updated_by).toBe(editorId);
    const max = (await sql('select max(sort_order)::int as m from courses')).rows[0].m;
    expect(row.sort_order).toBe(max); // new courses go to the end of the list
  });

  it('replaces children on update (reordered modules keep the new order)', async () => {
    const created = (await save(user(editorId), [null, null, course(uniq('sc')), modules('A', 'B', 'C'), faqs, batches, [trainerA]])).rows[0];
    const updated = (await save(user(editorId), [created.id, created.updated_at, course(created.slug), modules('C', 'A', 'B'), [], [], []])).rows[0];
    expect(updated.id).toBe(created.id);
    expect(await children(created.id)).toEqual({ modules: ['C', 'A', 'B'], positions: [0, 1, 2], faqs: 0, batches: 0, trainers: null });
  });

  it('a child-only change still moves updated_at, so other editors get a conflict', async () => {
    const created = (await save(user(editorId), [null, null, course(uniq('sc')), modules('A', 'B'), [], [], []])).rows[0];
    const updated = (await save(user(editorId), [created.id, created.updated_at, course(created.slug), modules('B', 'A'), [], [], []])).rows[0];
    expect(updated.updated_at).not.toBe(created.updated_at);
  });

  it('rejects a stale updated_at with STALE and changes nothing (409)', async () => {
    const created = (await save(user(editorId), [null, null, course(uniq('sc')), modules('A'), [], [], []])).rows[0];
    await save(user(editorId), [created.id, created.updated_at, course(created.slug, { title: 'First' }), modules('A'), [], [], []]);
    const stale = await trySave(user(editorId), [created.id, created.updated_at, course(created.slug, { title: 'Second' }), modules('X', 'Y'), [], [], []]);
    expect(stale.ok).toBe(false);
    expect(stale.message).toMatch(/^STALE/);
    const row = (await sql('select title from courses where id = $1', [created.id])).rows[0];
    expect(row.title).toBe('First');
    expect((await children(created.id)).modules).toEqual(['A']);
  });

  it('is atomic: a bad batch rolls back the course and every child', async () => {
    const slug = uniq('sc');
    const bad = await trySave(user(editorId), [null, null, course(slug), modules('A'), faqs, [{ label: 'x', start_date: '2027-05-02', end_date: '2027-05-01' }], [trainerA]]);
    expect(bad.ok).toBe(false);
    expect(bad.code).toBe('23514');
    expect((await sql('select count(*)::int as n from courses where slug = $1', [slug])).rows[0].n).toBe(0);
    expect((await sql(`select count(*)::int as n from course_modules m join courses c on c.id = m.course_id where c.slug = $1`, [slug])).rows[0].n).toBe(0);
  });

  it('is atomic on update: a failing child leaves the old course and children in place', async () => {
    const created = (await save(user(editorId), [null, null, course(uniq('sc')), modules('Keep'), faqs, [], [trainerA]])).rows[0];
    const bad = await trySave(user(editorId), [created.id, created.updated_at, course(created.slug, { title: 'Changed' }), modules('New'), faqs, [], ['00000000-0000-4000-8000-000000000000']]);
    expect(bad.ok).toBe(false);
    expect((await sql('select title from courses where id = $1', [created.id])).rows[0].title).toBe('Course');
    expect(await children(created.id)).toMatchObject({ modules: ['Keep'], faqs: 1, trainers: [trainerA] });
  });

  it('duplicate slug raises unique_violation', async () => {
    const slug = uniq('sc');
    await save(user(editorId), [null, null, course(slug), [], [], [], []]);
    expect((await trySave(user(editorId), [null, null, course(slug), [], [], [], []])).code).toBe('23505');
  });

  it('a slug rename records slug history for courses (308 redirect source)', async () => {
    const oldSlug = uniq('sc-old');
    const created = (await save(user(editorId), [null, null, course(oldSlug), [], [], [], []])).rows[0];
    const newSlug = uniq('sc-new');
    await save(user(editorId), [created.id, created.updated_at, course(newSlug), [], [], [], []]);
    const hist = await sql(`select entity_id from slug_history where entity_type = 'course' and old_slug = $1`, [oldSlug]);
    expect(hist.rows[0]?.entity_id).toBe(created.id);
  });

  it('anon cannot execute save_course or reorder_courses', async () => {
    expect((await trySave(ANON, [null, null, course(uniq('sc')), [], [], [], []])).code).toBe('42501');
    expect((await tryAs(ANON, 'select reorder_courses($1::uuid[])', [[]])).code).toBe('42501');
  });
});

describeDb('save_course and the 16-course cap (C-11)', () => {
  it('publishing a 17th course through save_course raises COURSE_LIMIT and writes nothing', async () => {
    await sql(`update courses set status = 'draft' where status = 'published'`);
    const slugs: string[] = [];
    for (let i = 0; i < 16; i++) {
      const slug = uniq(`cap-${i}`);
      slugs.push(slug);
      await save(user(editorId), [null, null, course(slug, { status: 'published' }), [], [], [], []]);
    }
    expect((await sql(`select count(*)::int as n from courses where status = 'published'`)).rows[0].n).toBe(16);

    // New course published straight away.
    const slug17 = uniq('cap-17');
    const insert = await trySave(user(editorId), [null, null, course(slug17, { status: 'published' }), modules('M'), [], [], []]);
    expect(insert.message).toContain('COURSE_LIMIT');
    expect((await sql('select count(*)::int as n from courses where slug = $1', [slug17])).rows[0].n).toBe(0);

    // Existing draft published: course and children unchanged.
    const draft = (await save(user(editorId), [null, null, course(uniq('cap-draft')), modules('Old'), [], [], []])).rows[0];
    const publish = await trySave(user(editorId), [draft.id, draft.updated_at, course(draft.slug, { status: 'published', title: 'Changed' }), modules('New'), [], [], []]);
    expect(publish.message).toContain('COURSE_LIMIT');
    const row = (await sql('select status, title from courses where id = $1', [draft.id])).rows[0];
    expect(row).toEqual({ status: 'draft', title: 'Course' });
    expect((await children(draft.id)).modules).toEqual(['Old']);

    // Updating an already-published course is unaffected.
    const live = (await sql('select id, updated_at::text as updated_at from courses where slug = $1', [slugs[0]])).rows[0];
    const ok = await trySave(user(editorId), [live.id, live.updated_at, course(slugs[0], { status: 'published', title: 'Edited' }), [], [], [], []]);
    expect(ok.ok).toBe(true);
    await sql(`update courses set status = 'draft' where status = 'published'`);
  });
});

describeDb('reorder_courses (C-10)', () => {
  async function allIds(): Promise<string[]> {
    return (await sql('select id from courses order by sort_order, id')).rows.map((r) => r.id as string);
  }

  it('sets sort_order 10, 20, 30… in one statement, in the given order', async () => {
    const ids = await allIds();
    const reversed = [...ids].reverse();
    await runAs(user(editorId), 'select reorder_courses($1::uuid[])', [reversed]);
    const after = (await sql('select id, sort_order from courses order by sort_order')).rows;
    expect(after.map((r) => r.id)).toEqual(reversed);
    expect(after.map((r) => r.sort_order)).toEqual(reversed.map((_, i) => (i + 1) * 10));
  });

  it('does not bump updated_at or updated_by, so open editors keep working', async () => {
    const created = (await save(user(editorId), [null, null, course(uniq('ro')), [], [], [], []])).rows[0];
    const other = await createAuthUser({ appMeta: { role: 'content_editor' } });
    const ids = await allIds();
    await runAs(user(other), 'select reorder_courses($1::uuid[])', [[created.id, ...ids.filter((i) => i !== created.id)]]);
    const row = (await sql('select updated_at::text as updated_at, updated_by, sort_order from courses where id = $1', [created.id])).rows[0];
    expect(row).toEqual({ updated_at: created.updated_at, updated_by: editorId, sort_order: 10 });
    // The editor's save with the loaded updated_at still succeeds.
    const saved = await trySave(user(editorId), [created.id, created.updated_at, course(created.slug, { title: 'Saved' }), [], [], [], []]);
    expect(saved.ok).toBe(true);
  });

  it('a content change through any path still moves updated_at', async () => {
    const created = (await save(user(editorId), [null, null, course(uniq('ro')), [], [], [], []])).rows[0];
    await runAs(user(editorId), `update courses set title = 'Direct', updated_at = '2000-01-01' where id = $1`, [created.id]);
    const row = (await sql(`select updated_at > now() - interval '1 minute' as fresh from courses where id = $1`, [created.id])).rows[0];
    expect(row.fresh).toBe(true); // a forged updated_at is never stored
  });

  it('maintenance (service role) can restore an exact updated_at; staff still cannot (migration 0910)', async () => {
    const created = (await save(user(editorId), [null, null, course(uniq('mt')), [], [], [], []])).rows[0];
    // Unpublish/republish style changes as service role, then restore the original timestamp.
    await runAs(SERVICE, `update courses set title = 'Changed' where id = $1`, [created.id]);
    await runAs(SERVICE, `update courses set title = 'Course', updated_at = $2::timestamptz where id = $1`, [created.id, created.updated_at]);
    const row = (await sql('select updated_at::text as updated_at, updated_by from courses where id = $1', [created.id])).rows[0];
    expect(row).toEqual({ updated_at: created.updated_at, updated_by: editorId });
    // A staff session forging the same value is ignored.
    await runAs(user(editorId), `update courses set title = 'Forged', updated_at = $2::timestamptz where id = $1`, [created.id, created.updated_at]);
    const forged = (await sql('select updated_at::text as updated_at from courses where id = $1', [created.id])).rows[0];
    expect(forged.updated_at).not.toBe(created.updated_at);
  });

  it('rejects an incomplete or duplicated list with STALE and changes nothing', async () => {
    const before = (await sql('select id, sort_order from courses order by id')).rows;
    const ids = await allIds();
    expect((await tryAs(user(editorId), 'select reorder_courses($1::uuid[])', [ids.slice(1)])).message).toMatch(/^STALE/);
    expect((await tryAs(user(editorId), 'select reorder_courses($1::uuid[])', [[ids[0], ...ids.slice(0, -1)]])).message).toMatch(/^STALE/);
    expect((await sql('select id, sort_order from courses order by id')).rows).toEqual(before);
  });
});
