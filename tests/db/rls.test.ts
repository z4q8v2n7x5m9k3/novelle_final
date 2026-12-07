/**
 * RLS matrix (A-10, A-07, B-04, B-05, C-12): for every table, what anon / content_editor / admin
 * can and cannot select, insert, update and delete. Every write attempt runs in a transaction
 * that is rolled back, so fixtures stay intact.
 */
import { beforeAll, expect, it } from 'vitest';
import {
  ANON,
  SERVICE,
  createAuthUser,
  describeDb,
  sleep,
  sql,
  tryAs,
  uniq,
  user,
  type Actor,
} from './support/db';

type Ids = Record<string, string>;
const ids: Ids = {};
let adminId = '';
let editorId = '';
let editor2Id = '';
let orphanUserId = '';
const sfx = uniq('rls');

async function one(text: string, params: unknown[] = []): Promise<string> {
  const res = await sql(text, params);
  return res.rows[0].id as string;
}

beforeAll(async () => {
  adminId = await createAuthUser({ email: `${sfx}-admin@test.local`, appMeta: { role: 'admin' } });
  editorId = await createAuthUser({ email: `${sfx}-editor@test.local`, appMeta: { role: 'content_editor' } });
  editor2Id = await createAuthUser({ email: `${sfx}-editor2@test.local`, appMeta: { role: 'content_editor' } });
  orphanUserId = await createAuthUser({ email: `${sfx}-orphan@test.local` });
  await sql('delete from public.profiles where id = $1', [orphanUserId]);

  ids.author = await one(`insert into authors (name, slug) values ('A', $1) returning id`, [`${sfx}-author`]);
  ids.category = await one(`insert into categories (name, slug) values ('C', $1) returning id`, [`${sfx}-cat`]);
  ids.category2 = await one(`insert into categories (name, slug) values ('C2', $1) returning id`, [`${sfx}-cat2`]);
  ids.trainer2 = await one(`insert into trainers (name, slug) values ('Tr2', $1) returning id`, [`${sfx}-trainer2`]);
  ids.tag2 = await one(`insert into tags (name, slug) values ('T2', $1) returning id`, [`${sfx}-tag2`]);
  ids.tag = await one(`insert into tags (name, slug) values ('T', $1) returning id`, [`${sfx}-tag`]);
  ids.trainer = await one(`insert into trainers (name, slug) values ('Tr', $1) returning id`, [`${sfx}-trainer`]);

  ids.livePost = await one(
    `insert into posts (title, slug, content_html, status, published_at, author_id)
     values ('Live', $1, '<p>x</p>', 'published', now() - interval '1 day', $2) returning id`,
    [`${sfx}-live`, ids.author],
  );
  ids.draftPost = await one(
    `insert into posts (title, slug, content_html, status) values ('Draft', $1, '<p>x</p>', 'draft') returning id`,
    [`${sfx}-draft`],
  );
  ids.scheduledPost = await one(
    `insert into posts (title, slug, content_html, status, published_at)
     values ('Sched', $1, '<p>x</p>', 'published', now() + interval '1 day') returning id`,
    [`${sfx}-sched`],
  );
  for (const p of [ids.livePost, ids.draftPost, ids.scheduledPost]) {
    await sql('insert into post_categories (post_id, category_id) values ($1, $2)', [p, ids.category]);
    await sql('insert into post_tags (post_id, tag_id) values ($1, $2)', [p, ids.tag]);
  }

  ids.pubCourse = await one(
    `insert into courses (title, slug, status) values ('Pub', $1, 'published') returning id`,
    [`${sfx}-pub`],
  );
  ids.draftCourse = await one(`insert into courses (title, slug) values ('Draft', $1) returning id`, [`${sfx}-dc`]);
  for (const c of [ids.pubCourse, ids.draftCourse]) {
    await sql(`insert into course_modules (course_id, title, position) values ($1, 'M', 0)`, [c]);
    await sql(`insert into course_faqs (course_id, question, answer_html, position) values ($1, 'Q', 'A', 0)`, [c]);
    await sql(`insert into course_batches (course_id, label, start_date) values ($1, 'B', current_date + 30)`, [c]);
    await sql(`insert into course_trainers (course_id, trainer_id) values ($1, $2)`, [c, ids.trainer]);
  }

  ids.media = await one(
    `insert into media_assets (storage_path, public_url, alt) values ($1, 'https://x/y.webp', 'a') returning id`,
    [`${sfx}/a.webp`],
  );
  ids.slugHistory = await one(
    `insert into slug_history (entity_type, old_slug, entity_id) values ('post', $1, $2) returning id`,
    [`${sfx}-old`, ids.livePost],
  );
  await sql(`insert into site_settings (key, value) values ($1, '"seo"'), ($2, '"contact"')`, [
    `seo.t_${sfx.replace(/-/g, '_')}`,
    `contact.t_${sfx.replace(/-/g, '_')}`,
  ]);
});

const seoKey = () => `seo.t_${sfx.replace(/-/g, '_')}`;
const contactKey = () => `contact.t_${sfx.replace(/-/g, '_')}`;

// ---------------------------------------------------------------------------
// SELECT visibility: how many of the fixture rows each actor can see.
// ---------------------------------------------------------------------------
type Visibility = { anon: number | 'denied'; editor: number | 'denied'; admin: number | 'denied' };

const selectCases: { table: string; where: () => [string, unknown[]]; expect: Visibility }[] = [
  { table: 'posts', where: () => ['id = any($1)', [[ids.livePost, ids.draftPost, ids.scheduledPost]]], expect: { anon: 1, editor: 3, admin: 3 } },
  { table: 'post_categories', where: () => ['category_id = $1', [ids.category]], expect: { anon: 1, editor: 3, admin: 3 } },
  { table: 'post_tags', where: () => ['tag_id = $1', [ids.tag]], expect: { anon: 1, editor: 3, admin: 3 } },
  { table: 'authors', where: () => ['id = $1', [ids.author]], expect: { anon: 1, editor: 1, admin: 1 } },
  { table: 'categories', where: () => ['id = $1', [ids.category]], expect: { anon: 1, editor: 1, admin: 1 } },
  { table: 'tags', where: () => ['id = $1', [ids.tag]], expect: { anon: 1, editor: 1, admin: 1 } },
  { table: 'trainers', where: () => ['id = $1', [ids.trainer]], expect: { anon: 1, editor: 1, admin: 1 } },
  { table: 'courses', where: () => ['id = any($1)', [[ids.pubCourse, ids.draftCourse]]], expect: { anon: 1, editor: 2, admin: 2 } },
  { table: 'course_modules', where: () => ['course_id = any($1)', [[ids.pubCourse, ids.draftCourse]]], expect: { anon: 1, editor: 2, admin: 2 } },
  { table: 'course_faqs', where: () => ['course_id = any($1)', [[ids.pubCourse, ids.draftCourse]]], expect: { anon: 1, editor: 2, admin: 2 } },
  { table: 'course_batches', where: () => ['course_id = any($1)', [[ids.pubCourse, ids.draftCourse]]], expect: { anon: 1, editor: 2, admin: 2 } },
  { table: 'course_trainers', where: () => ['course_id = any($1)', [[ids.pubCourse, ids.draftCourse]]], expect: { anon: 1, editor: 2, admin: 2 } },
  { table: 'media_assets', where: () => ['id = $1', [ids.media]], expect: { anon: 'denied', editor: 1, admin: 1 } },
  { table: 'slug_history', where: () => ['id = $1', [ids.slugHistory]], expect: { anon: 'denied', editor: 1, admin: 1 } },
  { table: 'site_settings', where: () => ['key = any($1)', [[seoKey(), contactKey()]]], expect: { anon: 2, editor: 2, admin: 2 } },
  { table: 'profiles', where: () => ['id = any($1)', [[adminId, editorId, editor2Id]]], expect: { anon: 'denied', editor: 1, admin: 3 } },
];

// ---------------------------------------------------------------------------
// Writes: one representative insert / update / delete per table.
// ---------------------------------------------------------------------------
type WriteCase = {
  table: string;
  insert: () => [string, unknown[]];
  update: () => [string, unknown[]];
  delete: () => [string, unknown[]];
  editor: { insert: boolean; update: boolean; delete: boolean };
};

const w = (s: string, p: unknown[] = []): [string, unknown[]] => [s, p];
const allTrue = { insert: true, update: true, delete: true };

const writeCases: WriteCase[] = [
  {
    table: 'posts',
    insert: () => w(`insert into posts (title, slug, content_html) values ('n', $1, '<p>n</p>')`, [uniq('p')]),
    update: () => w(`update posts set title = 'changed' where id = $1`, [ids.livePost]),
    delete: () => w(`delete from posts where id = $1`, [ids.draftPost]),
    editor: allTrue,
  },
  {
    table: 'post_categories',
    insert: () => w(`insert into post_categories (post_id, category_id) values ($1, $2)`, [ids.livePost, ids.category2]),
    update: () => w(`update post_categories set category_id = category_id where post_id = $1`, [ids.livePost]),
    delete: () => w(`delete from post_categories where post_id = $1`, [ids.livePost]),
    editor: allTrue,
  },
  {
    table: 'post_tags',
    insert: () => w(`insert into post_tags (post_id, tag_id) values ($1, $2)`, [ids.livePost, ids.tag2]),
    update: () => w(`update post_tags set tag_id = tag_id where post_id = $1`, [ids.livePost]),
    delete: () => w(`delete from post_tags where post_id = $1`, [ids.livePost]),
    editor: allTrue,
  },
  {
    table: 'authors',
    insert: () => w(`insert into authors (name, slug) values ('n', $1)`, [uniq('a')]),
    update: () => w(`update authors set bio = 'b' where id = $1`, [ids.author]),
    delete: () => w(`delete from authors where id = $1`, [ids.author]),
    editor: allTrue,
  },
  {
    table: 'categories',
    insert: () => w(`insert into categories (name, slug) values ('n', $1)`, [uniq('c')]),
    update: () => w(`update categories set name = 'n2' where id = $1`, [ids.category]),
    delete: () => w(`delete from categories where id = $1`, [ids.category]),
    editor: allTrue,
  },
  {
    table: 'tags',
    insert: () => w(`insert into tags (name, slug) values ('n', $1)`, [uniq('t')]),
    update: () => w(`update tags set name = 'n2' where id = $1`, [ids.tag]),
    delete: () => w(`delete from tags where id = $1`, [ids.tag]),
    editor: allTrue,
  },
  {
    table: 'trainers',
    insert: () => w(`insert into trainers (name, slug) values ('n', $1)`, [uniq('tr')]),
    update: () => w(`update trainers set bio = 'b' where id = $1`, [ids.trainer]),
    delete: () => w(`delete from trainers where id = $1`, [ids.trainer]),
    editor: allTrue,
  },
  {
    table: 'courses',
    insert: () => w(`insert into courses (title, slug) values ('n', $1)`, [uniq('co')]),
    update: () => w(`update courses set tagline = 't' where id = $1`, [ids.pubCourse]),
    delete: () => w(`delete from courses where id = $1`, [ids.draftCourse]),
    editor: allTrue,
  },
  {
    table: 'course_modules',
    insert: () => w(`insert into course_modules (course_id, title, position) values ($1, 'n', 5)`, [ids.pubCourse]),
    update: () => w(`update course_modules set title = 'n2' where course_id = $1`, [ids.pubCourse]),
    delete: () => w(`delete from course_modules where course_id = $1`, [ids.pubCourse]),
    editor: allTrue,
  },
  {
    table: 'course_faqs',
    insert: () => w(`insert into course_faqs (course_id, question, answer_html, position) values ($1, 'q', 'a', 5)`, [ids.pubCourse]),
    update: () => w(`update course_faqs set question = 'q2' where course_id = $1`, [ids.pubCourse]),
    delete: () => w(`delete from course_faqs where course_id = $1`, [ids.pubCourse]),
    editor: allTrue,
  },
  {
    table: 'course_batches',
    insert: () => w(`insert into course_batches (course_id, label, start_date) values ($1, 'n', current_date)`, [ids.pubCourse]),
    update: () => w(`update course_batches set label = 'n2' where course_id = $1`, [ids.pubCourse]),
    delete: () => w(`delete from course_batches where course_id = $1`, [ids.pubCourse]),
    editor: allTrue,
  },
  {
    table: 'course_trainers',
    insert: () => w(`insert into course_trainers (course_id, trainer_id, position) values ($1, $2, 1)`, [ids.pubCourse, ids.trainer2]),
    update: () => w(`update course_trainers set position = 3 where course_id = $1`, [ids.pubCourse]),
    delete: () => w(`delete from course_trainers where course_id = $1`, [ids.pubCourse]),
    editor: allTrue,
  },
  {
    table: 'media_assets',
    insert: () => w(`insert into media_assets (storage_path, public_url) values ($1, 'https://x/z.webp')`, [uniq('m')]),
    update: () => w(`update media_assets set alt = 'new' where id = $1`, [ids.media]),
    delete: () => w(`delete from media_assets where id = $1`, [ids.media]),
    editor: allTrue,
  },
  {
    table: 'slug_history',
    insert: () => w(`insert into slug_history (entity_type, old_slug, entity_id) values ('post', $1, $2)`, [uniq('h'), ids.livePost]),
    update: () => w(`update slug_history set created_at = now() where id = $1`, [ids.slugHistory]),
    delete: () => w(`delete from slug_history where id = $1`, [ids.slugHistory]),
    editor: { insert: false, update: false, delete: false },
  },
  {
    table: 'site_settings',
    insert: () => w(`insert into site_settings (key, value) values ($1, '"v"')`, [`seo.new_${sfx.replace(/-/g, '_')}`]),
    update: () => w(`update site_settings set value = '"x"' where key = $1`, [contactKey()]),
    delete: () => w(`delete from site_settings where key = $1`, [seoKey()]),
    editor: { insert: false, update: false, delete: false },
  },
  {
    table: 'profiles',
    insert: () => w(`insert into profiles (id, email) values ($1, 'o@test.local')`, [orphanUserId]),
    update: () => w(`update profiles set full_name = 'Changed' where id = $1`, [editor2Id]),
    delete: () => w(`delete from profiles where id = $1`, [editor2Id]),
    editor: { insert: false, update: false, delete: false },
  },
];

/** A write "succeeded" only if it ran without error AND touched at least one row. */
async function attempt(actor: Actor, [text, params]: [string, unknown[]]) {
  const out = await tryAs(actor, text, params);
  return out.ok && out.rowCount > 0;
}

describeDb('RLS: every table has RLS enabled and forced, and anon has no write grants', () => {
  it('relrowsecurity and relforcerowsecurity are on for every public table', async () => {
    const res = await sql(
      `select c.relname, c.relrowsecurity, c.relforcerowsecurity
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'`,
    );
    expect(res.rows.length).toBe(16);
    const missing = res.rows.filter((r) => !r.relrowsecurity || !r.relforcerowsecurity).map((r) => r.relname);
    expect(missing).toEqual([]);
  });

  it('anon holds no INSERT/UPDATE/DELETE/TRUNCATE privilege on any public table', async () => {
    const res = await sql(
      `select table_name, privilege_type from information_schema.role_table_grants
        where table_schema = 'public' and grantee = 'anon'
          and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')`,
    );
    expect(res.rows).toEqual([]);
  });
});

describeDb('RLS matrix: SELECT', () => {
  for (const c of selectCases) {
    it(`${c.table}: anon=${c.expect.anon} editor=${c.expect.editor} admin=${c.expect.admin}`, async () => {
      for (const [who, actor] of [
        ['anon', ANON],
        ['editor', user(editorId)],
        ['admin', user(adminId)],
      ] as const) {
        const [where, params] = c.where();
        const out = await tryAs(actor, `select count(*)::int as n from public.${c.table} where ${where}`, params);
        const expected = c.expect[who];
        if (expected === 'denied') {
          expect(out.ok, `${who} should be denied on ${c.table}`).toBe(false);
          expect(out.code).toBe('42501');
        } else {
          expect(out.ok, `${who} select on ${c.table}: ${out.message}`).toBe(true);
          expect(out.rows[0].n, `${who} visible rows on ${c.table}`).toBe(expected);
        }
      }
    });
  }
});

describeDb('RLS matrix: INSERT / UPDATE / DELETE', () => {
  for (const c of writeCases) {
    it(`${c.table}: anon none; editor ${JSON.stringify(c.editor)}; admin all`, async () => {
      for (const op of ['insert', 'update', 'delete'] as const) {
        expect(await attempt(ANON, c[op]()), `anon ${op} ${c.table}`).toBe(false);
        expect(await attempt(user(editorId), c[op]()), `editor ${op} ${c.table}`).toBe(c.editor[op]);
        expect(await attempt(user(adminId), c[op]()), `admin ${op} ${c.table}`).toBe(true);
      }
    });
  }
});

describeDb('RLS: targeted rules', () => {
  it('anon cannot see drafts or future-scheduled posts, even by slug', async () => {
    const out = await tryAs(ANON, 'select slug from posts where slug = any($1)', [[`${sfx}-draft`, `${sfx}-sched`]]);
    expect(out.ok).toBe(true);
    expect(out.rows).toEqual([]);
  });

  it('a scheduled post becomes visible to anon once published_at passes, with no other change (B-05)', async () => {
    const slug = uniq('soon');
    await sql(
      `insert into posts (title, slug, content_html, status, published_at)
       values ('Soon', $1, '<p>x</p>', 'published', clock_timestamp() + interval '2 seconds')`,
      [slug],
    );
    const before = await tryAs(ANON, 'select 1 from posts where slug = $1', [slug]);
    expect(before.rowCount).toBe(0);
    await sleep(2500);
    const after = await tryAs(ANON, 'select 1 from posts where slug = $1', [slug]);
    expect(after.rowCount).toBe(1);
  });

  it('anon cannot read draft course children through the parent', async () => {
    const out = await tryAs(ANON, 'select count(*)::int as n from course_modules where course_id = $1', [ids.draftCourse]);
    expect(out.rows[0].n).toBe(0);
  });

  it('editor cannot change any role, including their own (A-07)', async () => {
    for (const target of [editorId, editor2Id, adminId]) {
      const out = await tryAs(user(editorId), `update profiles set role = 'admin' where id = $1`, [target]);
      expect(out.rowCount).toBe(0);
    }
    const res = await sql('select role from profiles where id = $1', [editorId]);
    expect(res.rows[0].role).toBe('content_editor');
  });

  it('editor can update seo.* settings but not other settings', async () => {
    expect(await attempt(user(editorId), [`update site_settings set value = '"y"' where key = $1`, [seoKey()]])).toBe(true);
    expect(await attempt(user(editorId), [`update site_settings set value = '"y"' where key = $1`, [contactKey()]])).toBe(false);
    // Renaming a seo.* key to a non-seo key is blocked by WITH CHECK.
    const rename = await tryAs(user(editorId), `update site_settings set key = 'contact.hijack' where key = $1`, [seoKey()]);
    expect(rename.ok && rename.rowCount > 0).toBe(false);
  });

  it('staff can change only their own display name (migration 0600)', async () => {
    const own = await tryAs(user(editorId), `update profiles set full_name = 'Renamed Editor' where id = $1`, [editorId]);
    expect(own.ok && own.rowCount === 1).toBe(true);
    const email = await tryAs(user(editorId), `update profiles set email = 'spoof@test.local' where id = $1`, [editorId]);
    expect(email.ok).toBe(false);
    expect(email.code).toBe('42501');
    const other = await tryAs(user(editorId), `update profiles set full_name = 'Hacked' where id = $1`, [editor2Id]);
    expect(other.rowCount).toBe(0);
    const tooLong = await tryAs(user(editorId), `update profiles set full_name = repeat('x', 121) where id = $1`, [editorId]);
    expect(tooLong.ok).toBe(false);
    // Admins can still change roles and emails (last-admin guard aside).
    const adminEdit = await tryAs(user(adminId), `update profiles set email = 'new@test.local' where id = $1`, [editor2Id]);
    expect(adminEdit.ok && adminEdit.rowCount === 1).toBe(true);
  });

  it('editor reads only their own profile', async () => {
    const out = await tryAs(user(editorId), 'select id from profiles');
    expect(out.rows.map((r) => r.id)).toEqual([editorId]);
  });

  it('public redirect lookup works for anon only when the target is live', async () => {
    const live = await tryAs(SERVICE, `select public.resolve_slug_redirect('post', $1) as slug`, [`${sfx}-old`]);
    expect(live.rows[0].slug).toBe(`${sfx}-live`);
    await sql(`insert into slug_history (entity_type, old_slug, entity_id) values ('post', $1, $2)`, [`${sfx}-old-draft`, ids.draftPost]);
    const draft = await tryAs(SERVICE, `select public.resolve_slug_redirect('post', $1) as slug`, [`${sfx}-old-draft`]);
    expect(draft.rows[0].slug).toBeNull();
    const junk = await tryAs(SERVICE, `select public.resolve_slug_redirect('post', $1) as slug`, ['NOT A SLUG!']);
    expect(junk.ok).toBe(true);
    expect(junk.rows[0].slug).toBeNull();
  });

  it('redirect lookup and policy helpers are not callable by anon or authenticated (advisor 0028/0029)', async () => {
    for (const actor of [ANON, user(editorId)]) {
      const rpc = await tryAs(actor, `select public.resolve_slug_redirect('post', $1) as slug`, [`${sfx}-old`]);
      expect(rpc.ok).toBe(false);
    }
    const exposed = await sql(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef
          and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`,
    );
    expect(exposed.rows).toEqual([]);
  });

  it('created_by / updated_by are stamped from the JWT on staff writes', async () => {
    const slug = uniq('audit');
    const out = await tryAs(
      user(editorId),
      `insert into posts (title, slug, content_html) values ('a', $1, '<p>a</p>') returning created_by, updated_by`,
      [slug],
    );
    expect(out.rows[0]).toEqual({ created_by: editorId, updated_by: editorId });
  });
});
