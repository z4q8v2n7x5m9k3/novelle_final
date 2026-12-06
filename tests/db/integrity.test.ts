/**
 * Triggers and invariants: course cap (C-11), slug history (B-14), last-admin protection,
 * role escalation on sign-up (A-01), storage bucket (M-01, M-02).
 */
import { afterAll, beforeAll, expect, it } from 'vitest';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import {
  ANON,
  SERVICE,
  createAuthUser,
  dbContext,
  describeDb,
  describeHttp,
  getPool,
  httpSkipReason,
  runAs,
  sql,
  tryAs,
  uniq,
  user,
} from './support/db';

let editorId = '';

beforeAll(async () => {
  editorId = await createAuthUser({ appMeta: { role: 'content_editor' } });
});

// ---------------------------------------------------------------------------
// Course cap (C-11)
// ---------------------------------------------------------------------------
describeDb('course cap: maximum 16 published courses (C-11)', () => {
  const prefix = uniq('cap');
  const created: string[] = [];

  async function draftCourses(n: number): Promise<string[]> {
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      const res = await sql(`insert into courses (title, slug) values ('Cap', $1) returning id`, [`${prefix}-${created.length + i}`]);
      out.push(res.rows[0].id);
    }
    created.push(...out);
    return out;
  }

  async function publishedCount(): Promise<number> {
    return (await sql(`select count(*)::int as n from courses where status = 'published'`)).rows[0].n;
  }

  beforeAll(async () => {
    // Start from zero published courses (local databases only; see global-setup guard).
    await sql(`update courses set status = 'draft' where status = 'published'`);
  });

  afterAll(async () => {
    await sql('delete from courses where id = any($1)', [created]);
  });

  it('allows publishing up to 16 and rejects the 17th with COURSE_LIMIT', async () => {
    const courses = await draftCourses(17);
    for (const id of courses.slice(0, 16)) {
      await runAs(user(editorId), `update courses set status = 'published' where id = $1`, [id]);
    }
    expect(await publishedCount()).toBe(16);

    const seventeenth = await tryAs(user(editorId), `update courses set status = 'published' where id = $1`, [courses[16]]);
    expect(seventeenth.ok).toBe(false);
    expect(seventeenth.message).toContain('COURSE_LIMIT: maximum 16 published courses');

    const inserted = await tryAs(user(editorId), `insert into courses (title, slug, status) values ('x', $1, 'published')`, [uniq('cap-ins')]);
    expect(inserted.ok).toBe(false);
    expect(inserted.message).toContain('COURSE_LIMIT');

    // The service role (and even the table owner) cannot bypass it: it's a trigger, not RLS.
    const owner = await sql(`update courses set status = 'published' where id = $1`, [courses[16]]).catch((e: Error) => e);
    expect(owner).toBeInstanceOf(Error);
    expect(await publishedCount()).toBe(16);

    // Editing an already-published course is unaffected by the cap.
    await runAs(user(editorId), `update courses set tagline = 'still fine' where id = $1`, [courses[0]]);

    // Unpublish one -> the 17th can now be published.
    await runAs(user(editorId), `update courses set status = 'draft' where id = $1`, [courses[0]]);
    await runAs(user(editorId), `update courses set status = 'published' where id = $1`, [courses[16]]);
    expect(await publishedCount()).toBe(16);
  });

  it('two overlapping transactions cannot both take the last slot', async () => {
    await sql(`update courses set status = 'draft' where status = 'published'`);
    const pool = getPool();
    const slots = await draftCourses(15);
    for (const id of slots) await sql(`update courses set status = 'published' where id = $1`, [id]);
    const [a, b] = await draftCourses(2);

    const c1 = await pool.connect();
    const c2 = await pool.connect();
    try {
      await c1.query('begin');
      await c1.query(`update courses set status = 'published' where id = $1`, [a]);
      // c2 must wait on the advisory lock held by c1, then see 16 and fail.
      await c2.query('begin');
      const second = c2.query(`update courses set status = 'published' where id = $1`, [b]).then(
        () => 'ok' as const,
        (e: Error) => e.message,
      );
      await new Promise((r) => setTimeout(r, 300));
      await c1.query('commit');
      const result = await second;
      await c2.query('rollback').catch(() => {});
      expect(result).toContain('COURSE_LIMIT');
    } finally {
      c1.release();
      c2.release();
    }
    expect(await publishedCount()).toBe(16);
  });

  it('a burst of concurrent publishes never exceeds 16', async () => {
    await sql(`update courses set status = 'draft' where status = 'published'`);
    const base = await draftCourses(13);
    for (const id of base) await sql(`update courses set status = 'published' where id = $1`, [id]);
    const contenders = await draftCourses(8);

    const results = await Promise.allSettled(
      contenders.map(async (id) => {
        const client = new pg.Client({ connectionString: dbContext.url! });
        await client.connect();
        try {
          await client.query(`update courses set status = 'published' where id = $1`, [id]);
        } finally {
          await client.end();
        }
      }),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(5);
    expect(await publishedCount()).toBe(16);
  });
});

// ---------------------------------------------------------------------------
// Slug history (B-14)
// ---------------------------------------------------------------------------
describeDb('slug history (B-14)', () => {
  it('renaming creates a redirect row; renaming back removes it; chains collapse', async () => {
    const a = uniq('slug-a');
    const b = uniq('slug-b');
    const c = uniq('slug-c');
    const res = await sql(
      `insert into posts (title, slug, content_html, status) values ('S', $1, '<p>x</p>', 'published') returning id`,
      [a],
    );
    const id = res.rows[0].id;
    const history = async () =>
      (await sql(`select old_slug from slug_history where entity_type = 'post' and entity_id = $1 order by old_slug`, [id])).rows.map(
        (r) => r.old_slug,
      );

    await runAs(user(editorId), 'update posts set slug = $1 where id = $2', [b, id]);
    expect(await history()).toEqual([a]);

    await runAs(user(editorId), 'update posts set slug = $1 where id = $2', [c, id]);
    expect((await history()).sort()).toEqual([a, b].sort());
    // Both old slugs resolve straight to the current one (no chains).
    for (const old of [a, b]) {
      const out = await tryAs(SERVICE, `select public.resolve_slug_redirect('post', $1) as slug`, [old]);
      expect(out.rows[0].slug).toBe(c);
    }

    // Renaming back to an old slug removes it from history (no loop).
    await runAs(user(editorId), 'update posts set slug = $1 where id = $2', [a, id]);
    expect((await history()).sort()).toEqual([b, c].sort());
    const self = await tryAs(SERVICE, `select public.resolve_slug_redirect('post', $1) as slug`, [a]);
    expect(self.rows[0].slug).toBeNull();
  });

  it('a new entity taking an old slug clears that redirect, and deletes clear history', async () => {
    const old = uniq('taken');
    const fresh = uniq('fresh');
    const first = (await sql(`insert into courses (title, slug) values ('1', $1) returning id`, [old])).rows[0].id;
    await sql('update courses set slug = $1 where id = $2', [fresh, first]);
    expect((await sql(`select 1 from slug_history where entity_type = 'course' and old_slug = $1`, [old])).rowCount).toBe(1);

    await sql(`insert into courses (title, slug) values ('2', $1)`, [old]);
    expect((await sql(`select 1 from slug_history where entity_type = 'course' and old_slug = $1`, [old])).rowCount).toBe(0);

    const p = uniq('del');
    const pid = (await sql(`insert into posts (title, slug, content_html) values ('d', $1, 'x') returning id`, [p])).rows[0].id;
    await sql('update posts set slug = $1 where id = $2', [uniq('del2'), pid]);
    await sql('delete from posts where id = $1', [pid]);
    expect((await sql('select 1 from slug_history where entity_id = $1', [pid])).rowCount).toBe(0);
  });

  it('rejects invalid slugs at the database level (B-12)', async () => {
    for (const bad of ['Upper', 'double--dash', '-lead', 'trail-', 'sp ace', '', 'a'.repeat(121)]) {
      const out = await tryAs(SERVICE, `insert into posts (title, slug, content_html) values ('x', $1, 'x')`, [bad]);
      expect(out.ok, `slug ${JSON.stringify(bad)} must be rejected`).toBe(false);
    }
  });

  it('enforces published_at for published rows and alt text for images', async () => {
    const noAlt = await tryAs(SERVICE, `insert into posts (title, slug, content_html, featured_image_url) values ('x', $1, 'x', '/a.webp')`, [uniq('noalt')]);
    expect(noAlt.ok).toBe(false);
    expect(noAlt.message).toContain('posts_featured_alt_required');
    // Publishing without a date stamps now() instead of failing.
    const stamped = await tryAs(SERVICE, `insert into posts (title, slug, content_html, status) values ('x', $1, 'x', 'published') returning published_at`, [uniq('stamp')]);
    expect(stamped.rows[0].published_at).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Last admin
// ---------------------------------------------------------------------------
describeDb('last-admin protection', () => {
  it('cannot demote or delete the only admin; can once another admin exists', async () => {
    // Ensure a known state: exactly one admin among profiles (local DB only).
    const adminA = await createAuthUser({ appMeta: { role: 'admin' } });
    await sql(`update profiles set role = 'content_editor' where role = 'admin' and id <> $1`, [adminA]);

    const demote = await tryAs(user(adminA), `update profiles set role = 'content_editor' where id = $1`, [adminA]);
    expect(demote.ok).toBe(false);
    expect(demote.message).toContain('LAST_ADMIN');

    const del = await tryAs(user(adminA), 'delete from profiles where id = $1', [adminA]);
    expect(del.ok).toBe(false);
    expect(del.message).toContain('LAST_ADMIN');

    // Deleting the auth user cascades to the profile and is blocked too.
    const cascade = await sql('delete from auth.users where id = $1', [adminA]).catch((e: Error) => e);
    expect(cascade).toBeInstanceOf(Error);

    const adminB = await createAuthUser({ appMeta: { role: 'admin' } });
    await runAs(user(adminA), `update profiles set role = 'content_editor' where id = $1`, [adminA]);
    const roles = await sql('select id, role from profiles where id = any($1)', [[adminA, adminB]]);
    expect(Object.fromEntries(roles.rows.map((r) => [r.id, r.role]))).toEqual({ [adminA]: 'content_editor', [adminB]: 'admin' });
  });
});

// ---------------------------------------------------------------------------
// Sign-up role escalation (A-01)
// ---------------------------------------------------------------------------
describeDb('profile creation: role only from app_metadata (A-01)', () => {
  it.each([
    ['user_metadata role=admin is ignored', {}, { role: 'admin' }, 'content_editor'],
    ['app_metadata role=admin is honoured', { role: 'admin' }, {}, 'admin'],
    ['app_metadata role=content_editor', { role: 'content_editor' }, { role: 'admin' }, 'content_editor'],
    ['unknown app_metadata role falls back', { role: 'superuser' }, {}, 'content_editor'],
    ['no metadata defaults to content_editor', {}, {}, 'content_editor'],
  ])('%s', async (_label, appMeta, userMeta, expected) => {
    const id = await createAuthUser({ appMeta, userMeta });
    const res = await sql('select role, email from profiles where id = $1', [id]);
    expect(res.rows[0].role).toBe(expected);
  });

  it('full_name is copied from user_metadata (harmless) while role is not', async () => {
    const id = await createAuthUser({ userMeta: { full_name: '  Jane Doe ', role: 'admin' } });
    const res = await sql('select role, full_name from profiles where id = $1', [id]);
    expect(res.rows[0]).toEqual({ role: 'content_editor', full_name: 'Jane Doe' });
  });
});

describeDb('role sync from app_metadata after insert (A-01, migration 0700)', () => {
  // Supabase Auth's admin createUser() inserts the row, then stores app_metadata in an UPDATE.
  async function createUserLikeGoTrue(appMeta: Record<string, unknown>, userMeta: Record<string, unknown> = {}) {
    const id = await createAuthUser({ appMeta: { provider: 'email' }, userMeta });
    await sql(`update auth.users set raw_app_meta_data = raw_app_meta_data || $2::jsonb where id = $1`, [id, appMeta]);
    return id;
  }
  const roleOf = async (id: string) => (await sql('select role from profiles where id = $1', [id])).rows[0].role;

  it('createUser with app_metadata.role=admin ends up admin with no extra step', async () => {
    const id = await createUserLikeGoTrue({ role: 'admin' });
    expect(await roleOf(id)).toBe('admin');
  });

  it('later app_metadata role changes are applied', async () => {
    const id = await createUserLikeGoTrue({ role: 'admin' });
    await sql(`update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"content_editor"}' where id = $1`, [id]);
    expect(await roleOf(id)).toBe('content_editor');
  });

  it('user_metadata and unknown roles are ignored', async () => {
    const id = await createUserLikeGoTrue({ role: 'superuser' }, { role: 'admin' });
    expect(await roleOf(id)).toBe('content_editor');
    await sql(`update auth.users set raw_user_meta_data = '{"role":"admin"}' where id = $1`, [id]);
    expect(await roleOf(id)).toBe('content_editor');
  });

  it('respects the last-admin guard', async () => {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query('begin');
      const id = (await client.query(
        `insert into auth.users (id, email, aud, role, raw_app_meta_data) values (gen_random_uuid(), $1, 'authenticated', 'authenticated', '{"role":"admin"}') returning id`,
        [`${uniq('solo')}@test.local`],
      )).rows[0].id as string;
      // Leave this user as the only admin inside the transaction, then try to demote via app_metadata.
      await client.query(`update public.profiles set role = 'content_editor' where role = 'admin' and id <> $1`, [id]);
      await expect(
        client.query(`update auth.users set raw_app_meta_data = '{"role":"content_editor"}' where id = $1`, [id]),
      ).rejects.toThrow(/LAST_ADMIN/);
    } finally {
      await client.query('rollback');
      client.release();
    }
  });
});

describeHttp('sign-up via the Auth API is disabled (A-01)', () => {
  it('signUp is rejected even when it requests role=admin', async () => {
    const http = dbContext.http!;
    const client = createClient(http.url, http.anonKey, { auth: { persistSession: false } });
    const { error } = await client.auth.signUp({
      email: `${uniq('signup')}@test.local`,
      password: 'Sup3r-secret-pass!',
      options: { data: { role: 'admin' } },
    });
    expect(error).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Storage (M-01, M-02)
// ---------------------------------------------------------------------------
describeDb('storage: media bucket (M-01, M-02)', () => {
  it('bucket is public, 8 MB, WebP only', async () => {
    const res = await sql(`select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'media'`);
    expect(res.rows[0]).toEqual({ public: true, file_size_limit: '8388608', allowed_mime_types: ['image/webp'] });
  });

  it('no client write policies exist on storage.objects', async () => {
    const res = await sql(
      `select policyname, cmd, roles from pg_policies
        where schemaname = 'storage' and tablename = 'objects' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')`,
    );
    const clientPolicies = res.rows.filter((r) => {
      const roles = String(r.roles);
      return roles.includes('anon') || roles.includes('authenticated') || roles.includes('public');
    });
    expect(clientPolicies).toEqual([]);
  });

  it('anon and authenticated cannot insert objects into media; service role can', async () => {
    const insert = `insert into storage.objects (bucket_id, name, metadata) values ('media', $1, '{"mimetype":"image/webp"}')`;
    expect((await tryAs(ANON, insert, [uniq('anon') + '.webp'])).ok).toBe(false);
    expect((await tryAs(user(editorId), insert, [uniq('auth') + '.webp'])).ok).toBe(false);
    expect((await tryAs(SERVICE, insert, [uniq('svc') + '.webp'])).ok).toBe(true);
  });
});

describeHttp('storage API uploads (M-01, M-02)', () => {
  const webp = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64');

  it('anon and authenticated uploads are rejected; service role WebP upload succeeds', async () => {
    const http = dbContext.http!;
    const anon = createClient(http.url, http.anonKey, { auth: { persistSession: false } });
    const anonUp = await anon.storage.from('media').upload(`${uniq('anon')}.webp`, webp, { contentType: 'image/webp' });
    expect(anonUp.error).not.toBeNull();

    const service = createClient(http.url, http.serviceKey, { auth: { persistSession: false } });
    const ok = await service.storage.from('media').upload(`${uniq('svc')}.webp`, webp, { contentType: 'image/webp' });
    expect(ok.error).toBeNull();
  });

  it('non-WebP uploads are rejected by the bucket even for the service role', async () => {
    const http = dbContext.http!;
    const service = createClient(http.url, http.serviceKey, { auth: { persistSession: false } });
    const png = await service.storage.from('media').upload(`${uniq('png')}.png`, Buffer.from('89504e47', 'hex'), { contentType: 'image/png' });
    expect(png.error).not.toBeNull();
  });
});

if (httpSkipReason) {
  process.stderr.write(`[test:db] HTTP storage/auth tests skipped: ${httpSkipReason}\n`);
}
