/**
 * save_post() and media_usage() from migration 0800 (B-01, B-02, B-11, B-12, M-04).
 */
import { beforeAll, expect, it } from 'vitest';
import { ANON, createAuthUser, describeDb, runAs, sql, tryAs, uniq, user } from './support/db';

let editorId = '';
let catA = '';
let catB = '';
let tagA = '';

beforeAll(async () => {
  editorId = await createAuthUser({ appMeta: { role: 'content_editor' } });
  catA = (await sql(`insert into categories (name, slug) values ('Cat A', $1) returning id`, [uniq('cat-a')])).rows[0].id;
  catB = (await sql(`insert into categories (name, slug) values ('Cat B', $1) returning id`, [uniq('cat-b')])).rows[0].id;
  tagA = (await sql(`insert into tags (name, slug) values ('Tag A', $1) returning id`, [uniq('tag-a')])).rows[0].id;
});

const SAVE = 'select id, updated_at::text as updated_at from save_post($1, $2::timestamptz, $3::jsonb, $4::uuid[], $5::uuid[])';
const body = (slug: string, extra: Record<string, unknown> = {}) => ({
  title: 'Post', slug, content_html: '<p>Hi</p>', status: 'draft', ...extra,
});

describeDb('save_post (B-01, B-02, B-11)', () => {
  it('creates a post with categories and tags in one call, stamping created_by', async () => {
    const slug = uniq('sp');
    const res = await runAs(user(editorId), SAVE, [null, null, body(slug), [catA, catB, catA], [tagA]]);
    const id = res.rows[0].id as string;
    const links = await sql(
      `select (select count(*) from post_categories where post_id = $1)::int as cats,
              (select count(*) from post_tags where post_id = $1)::int as tags,
              (select created_by from posts where id = $1) as created_by`,
      [id],
    );
    expect(links.rows[0]).toEqual({ cats: 2, tags: 1, created_by: editorId });
  });

  it('updates with the loaded updated_at and replaces links', async () => {
    const slug = uniq('sp');
    const created = (await runAs(user(editorId), SAVE, [null, null, body(slug), [catA], [tagA]])).rows[0];
    const updated = (await runAs(user(editorId), SAVE, [created.id, created.updated_at, body(slug, { title: 'New' }), [catB], []])).rows[0];
    expect(updated.id).toBe(created.id);
    const row = await sql(
      `select title, (select array_agg(category_id) from post_categories where post_id = $1) as cats,
              (select count(*) from post_tags where post_id = $1)::int as tags from posts where id = $1`,
      [created.id],
    );
    expect(row.rows[0]).toEqual({ title: 'New', cats: [catB], tags: 0 });
  });

  it('rejects a stale updated_at with STALE and changes nothing', async () => {
    const slug = uniq('sp');
    const created = (await runAs(user(editorId), SAVE, [null, null, body(slug), [catA], []])).rows[0];
    await runAs(user(editorId), SAVE, [created.id, created.updated_at, body(slug, { title: 'First' }), [catA], []]);
    const stale = await tryAs(user(editorId), SAVE, [created.id, created.updated_at, body(slug, { title: 'Second' }), [], []]);
    expect(stale.ok).toBe(false);
    expect(stale.message).toMatch(/^STALE/);
    expect((await sql('select title from posts where id = $1', [created.id])).rows[0].title).toBe('First');
  });

  it('a link failure rolls back the post too (single transaction)', async () => {
    const slug = uniq('sp');
    const bad = await tryAs(user(editorId), SAVE, [null, null, body(slug), ['00000000-0000-4000-8000-000000000000'], []]);
    expect(bad.ok).toBe(false);
    expect((await sql('select count(*)::int as n from posts where slug = $1', [slug])).rows[0].n).toBe(0);
  });

  it('duplicate slug raises unique_violation', async () => {
    const slug = uniq('sp');
    await runAs(user(editorId), SAVE, [null, null, body(slug), [], []]);
    const dup = await tryAs(user(editorId), SAVE, [null, null, body(slug), [], []]);
    expect(dup.code).toBe('23505');
  });

  it('anon cannot execute save_post or media_usage', async () => {
    expect((await tryAs(ANON, SAVE, [null, null, body(uniq('sp')), [], []])).code).toBe('42501');
    expect((await tryAs(ANON, 'select * from media_usage($1)', ['x'])).code).toBe('42501');
  });
});

describeDb('media_usage (M-04 delete guard)', () => {
  it('finds featured and inline uses', async () => {
    const url = `https://example.supabase.co/storage/v1/object/public/media/2026/12/${uniq('img')}.webp`;
    const slugA = uniq('mu');
    const slugB = uniq('mu');
    await runAs(user(editorId), SAVE, [null, null, body(slugA, { featured_image_url: url, featured_image_alt: 'Alt' }), [], []]);
    await runAs(user(editorId), SAVE, [null, null, body(slugB, { content_html: `<p><img src="${url}" alt="x"></p>` }), [], []]);
    const res = await runAs(user(editorId), 'select field from media_usage($1) order by field', [url]);
    expect(res.rows.map((r) => r.field)).toEqual(['article body', 'featured image']);
    const none = await runAs(user(editorId), 'select * from media_usage($1)', [`${url}.unused`]);
    expect(none.rowCount).toBe(0);
  });
});

describeDb('role sync from app_metadata (migration 0700, A-01, A-07)', () => {
  const roleOf = async (id: string) => (await sql('select role from profiles where id = $1', [id])).rows[0].role;

  it('applies the role once Auth stores app_metadata after the insert', async () => {
    const id = await createAuthUser({ appMeta: {} }); // as GoTrue: row first, metadata later
    expect(await roleOf(id)).toBe('content_editor');
    await sql(`update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where id = $1`, [id]);
    expect(await roleOf(id)).toBe('admin');
  });

  it('ignores unknown roles and user_metadata', async () => {
    const id = await createAuthUser({ appMeta: {} });
    await sql(`update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"superuser"}' where id = $1`, [id]);
    await sql(`update auth.users set raw_user_meta_data = '{"role":"admin"}' where id = $1`, [id]);
    expect(await roleOf(id)).toBe('content_editor');
  });
});
