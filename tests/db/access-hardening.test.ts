/**
 * Role safety and database-enforced MFA (A-01, A-05, A-07, A-10; migration 20261207000100).
 * Every write attempt is rolled back (tryAs).
 */
import { beforeAll, expect, it } from 'vitest';
import { createAuthUser, describeDb, getPool, sql, tryAs, uniq, user, type Actor } from './support/db';

const sfx = uniq('acc');
let norole = '';
let editor = '';
let editorMfa = '';
let adminMfa = '';
let unverified = '';
let draftPost = '';
let livePost = '';
let draftCourse = '';

/** One insert/update/delete (and staff-only read) per staff-writable table. */
let writes: { label: string; text: string; params: unknown[]; adminOnly?: boolean }[] = [];

beforeAll(async () => {
  norole = await createAuthUser({});
  editor = await createAuthUser({ appMeta: { role: 'content_editor' } });
  editorMfa = await createAuthUser({ appMeta: { role: 'content_editor' } });
  adminMfa = await createAuthUser({ appMeta: { role: 'admin' } });
  unverified = await createAuthUser({ appMeta: { role: 'content_editor' } });
  await sql(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified'), ($2, 'verified'), ($3, 'unverified')`, [editorMfa, adminMfa, unverified]);

  const one = async (t: string, p: unknown[]) => (await sql(t, p)).rows[0].id as string;
  draftPost = await one(`insert into posts (title, slug) values ('D', $1) returning id`, [`${sfx}-draft`]);
  livePost = await one(`insert into posts (title, slug, status, published_at) values ('L', $1, 'published', now() - interval '1 day') returning id`, [`${sfx}-live`]);
  draftCourse = await one(`insert into courses (title, slug) values ('C', $1) returning id`, [`${sfx}-course`]);
  const cat = await one(`insert into categories (name, slug) values ('C', $1) returning id`, [`${sfx}-cat`]);
  const tag = await one(`insert into tags (name, slug) values ('T', $1) returning id`, [`${sfx}-tag`]);
  const trainer = await one(`insert into trainers (name, slug) values ('T', $1) returning id`, [`${sfx}-tr`]);
  const author = await one(`insert into authors (name, slug) values ('A', $1) returning id`, [`${sfx}-au`]);
  const media = await one(`insert into media_assets (storage_path, public_url, alt) values ($1, 'https://x/y.webp', 'a') returning id`, [`${sfx}.webp`]);
  await sql(`insert into site_settings (key, value) values ($1, '"v"')`, [`seo.${sfx.replace(/-/g, '_')}`]);
  await sql(`insert into course_modules (course_id, title, position) values ($1, 'M', 0)`, [draftCourse]);

  const w = (label: string, text: string, params: unknown[], adminOnly = false) => ({ label, text, params, adminOnly });
  writes = [
    w('posts insert', `insert into posts (title, slug) values ('n', $1)`, [uniq('p')]),
    w('posts update', `update posts set title = 'x' where id = $1`, [livePost]),
    w('posts delete', `delete from posts where id = $1`, [livePost]),
    w('post_categories insert', `insert into post_categories values ($1, $2)`, [livePost, cat]),
    w('post_tags insert', `insert into post_tags values ($1, $2)`, [livePost, tag]),
    w('courses insert', `insert into courses (title, slug) values ('n', $1)`, [uniq('c')]),
    w('courses update', `update courses set tagline = 'x' where id = $1`, [draftCourse]),
    w('course_modules delete', `delete from course_modules where course_id = $1`, [draftCourse]),
    w('course_modules insert', `insert into course_modules (course_id, title, position) values ($1, 'M', 1)`, [draftCourse]),
    w('course_faqs insert', `insert into course_faqs (course_id, question, answer_html, position) values ($1, 'q', 'a', 1)`, [draftCourse]),
    w('course_batches insert', `insert into course_batches (course_id, label, start_date) values ($1, 'b', current_date)`, [draftCourse]),
    w('course_trainers insert', `insert into course_trainers (course_id, trainer_id) values ($1, $2)`, [draftCourse, trainer]),
    w('authors update', `update authors set name = 'x' where id = $1`, [author]),
    w('categories update', `update categories set name = 'x' where id = $1`, [cat]),
    w('tags delete', `delete from tags where id = $1`, [tag]),
    w('trainers update', `update trainers set name = 'x' where id = $1`, [trainer]),
    w('media_assets update', `update media_assets set alt = 'x' where id = $1`, [media]),
    w('site_settings update', `update site_settings set value = '"x"' where key = $1`, [`seo.${sfx.replace(/-/g, '_')}`]),
    w('slug_history insert', `insert into slug_history (entity_type, old_slug, entity_id) values ('post', $1, $2)`, [uniq('h'), livePost], true),
    w('profiles update', `update profiles set full_name = 'x' where id = $1`, [editor], true),
    w('read draft post', `select 1 from posts where id = $1`, [draftPost]),
    w('read draft course', `select 1 from courses where id = $1`, [draftCourse]),
    w('read draft modules', `select 1 from course_modules where course_id = $1`, [draftCourse]),
    w('read media_assets', `select 1 from media_assets where id = $1`, [media]),
  ];
});

const worked = async (actor: Actor, w: { text: string; params: unknown[] }) => {
  const out = await tryAs(actor, w.text, w.params);
  return out.ok && out.rowCount > 0;
};

async function outcomes(actor: Actor, admin = false): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  for (const w of writes) if (admin || !w.adminOnly) out[w.label] = await worked(actor, w);
  return out;
}
const all = (o: Record<string, boolean>, v: boolean) => Object.fromEntries(Object.keys(o).map((k) => [k, v]));

describeDb('a user without a role has no staff access (QA bug 1)', () => {
  it('a new auth user gets role null', async () => {
    expect((await sql('select role from profiles where id = $1', [norole])).rows[0].role).toBeNull();
  });

  it('cannot read or write anything staff-only', async () => {
    const o = await outcomes(user(norole), true);
    expect(o).toEqual(all(o, false));
  });

  it('cannot read, rename or promote its own profile', async () => {
    expect((await tryAs(user(norole), 'select id from profiles')).rows).toEqual([]);
    for (const set of [`full_name = 'x'`, `role = 'admin'`]) {
      expect(await worked(user(norole), { text: `update profiles set ${set} where id = $1`, params: [norole] })).toBe(false);
    }
  });

  it('cannot use the save functions', async () => {
    const post = await tryAs(user(norole), `select * from save_post(null, null, $1::jsonb, '{}', '{}')`, [{ title: 'x', slug: uniq('np'), content_html: 'x' }]);
    expect(post.ok).toBe(false);
    const settings = await tryAs(user(norole), `select * from save_settings($1::jsonb)`, [JSON.stringify([{ key: 'seo.x', value: 1, expected_updated_at: '2026-01-01' }])]);
    expect(settings.code).toBe('42501');
  });

  it('the last admin cannot be reduced to no role', async () => {
    const client = await getPool().connect();
    try {
      await client.query('begin');
      await client.query(`update profiles set role = 'content_editor' where role = 'admin' and id <> $1`, [adminMfa]);
      await expect(client.query('update profiles set role = null where id = $1', [adminMfa])).rejects.toThrow(/LAST_ADMIN/);
    } finally {
      await client.query('rollback');
      client.release();
    }
  });
});

describeDb('MFA is enforced by the database (QA bug 6)', () => {
  it('verified factor + aal1 session: every staff read and write is denied', async () => {
    for (const actor of [user(editorMfa, 'aal1'), user(editorMfa)]) {
      const o = await outcomes(actor);
      expect(o).toEqual(all(o, false));
    }
    const admin = await outcomes(user(adminMfa, 'aal1'), true);
    expect(admin).toEqual(all(admin, false));
    const rpc = await tryAs(user(editorMfa, 'aal1'), `select * from save_post(null, null, $1::jsonb, '{}', '{}')`, [{ title: 'x', slug: uniq('mp'), content_html: 'x' }]);
    expect(rpc.ok).toBe(false);
  });

  it('verified factor + aal2 session: everything is allowed', async () => {
    const o = await outcomes(user(editorMfa, 'aal2'));
    expect(o).toEqual(all(o, true));
    const admin = await outcomes(user(adminMfa, 'aal2'), true);
    expect(admin).toEqual(all(admin, true));
  });

  it('no factor, or one never verified: unaffected at aal1', async () => {
    for (const id of [editor, unverified]) {
      const o = await outcomes(user(id, 'aal1'));
      expect(o).toEqual(all(o, true));
    }
  });

  it('sign-in can still read its own role at aal1, and only its own', async () => {
    const res = await tryAs(user(adminMfa, 'aal1'), 'select id from profiles');
    expect(res.rows).toEqual([{ id: adminMfa }]);
  });

  it('public rows stay readable at aal1', async () => {
    expect(await worked(user(editorMfa, 'aal1'), { text: 'select 1 from posts where id = $1', params: [livePost] })).toBe(true);
  });

  it('every public table has restrictive MFA policies for insert, update and delete', async () => {
    const res = await sql(`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'
         and (select count(distinct p.cmd) from pg_policies p
               where p.schemaname = 'public' and p.tablename = c.relname and p.permissive = 'RESTRICTIVE'
                 and p.cmd in ('INSERT', 'UPDATE', 'DELETE') and coalesce(p.qual, p.with_check) like '%mfa_satisfied%') < 3`);
    expect(res.rows).toEqual([]);
  });
});
