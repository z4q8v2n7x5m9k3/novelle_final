/**
 * save_settings (P5, migration 1000): one transaction, stale-edit check, role check before RLS.
 */
import { beforeAll, expect, it } from 'vitest';
import { ANON, createAuthUser, describeDb, sql, tryAs, uniq, user } from './support/db';

let adminId = '';
let editorId = '';
let seoKey = '';
let siteKey = '';
let seoStamp = '';
let siteStamp = '';

const call = (items: unknown) => `select key, value, updated_at::text as updated_at from public.save_settings('${JSON.stringify(items).replace(/'/g, "''")}'::jsonb)`;

describeDb('save_settings (P5)', () => {
  beforeAll(async () => {
    const sfx = uniq('set').replace(/-/g, '_');
    adminId = await createAuthUser({ email: `${sfx}-admin@test.local`, appMeta: { role: 'admin' } });
    editorId = await createAuthUser({ email: `${sfx}-editor@test.local`, appMeta: { role: 'content_editor' } });
    seoKey = `seo.t_${sfx}`;
    siteKey = `contact.t_${sfx}`;
    const rows = await sql(
      `insert into site_settings (key, value) values ($1, '"a"'), ($2, '"b"') returning key, updated_at::text as updated_at`,
      [seoKey, siteKey],
    );
    seoStamp = rows.rows.find((r) => r.key === seoKey).updated_at;
    siteStamp = rows.rows.find((r) => r.key === siteKey).updated_at;
  });

  it('admin saves several keys at once and gets the new rows back', async () => {
    const out = await tryAs(user(adminId), call([
      { key: seoKey, value: 'x', expected_updated_at: seoStamp },
      { key: siteKey, value: { n: 1 }, expected_updated_at: siteStamp },
    ]));
    expect(out.ok, out.message).toBe(true);
    expect(out.rows.map((r) => [r.key, r.value])).toEqual([[seoKey, 'x'], [siteKey, { n: 1 }]]);
  });

  it('editor may save seo.* keys', async () => {
    const out = await tryAs(user(editorId), call([{ key: seoKey, value: 'y', expected_updated_at: seoStamp }]));
    expect(out.ok, out.message).toBe(true);
  });

  it('editor saving a non-seo key → 42501 FORBIDDEN, nothing changes', async () => {
    const out = await tryAs(user(editorId), call([
      { key: seoKey, value: 'y', expected_updated_at: seoStamp },
      { key: siteKey, value: 'z', expected_updated_at: siteStamp },
    ]));
    expect(out).toMatchObject({ ok: false, code: '42501' });
    expect(out.message).toBe(`FORBIDDEN:${siteKey}`);
  });

  it('a stale updated_at → P0001 STALE and the whole save rolls back', async () => {
    const out = await tryAs(user(adminId), call([
      { key: seoKey, value: 'ok', expected_updated_at: seoStamp },
      { key: siteKey, value: 'late', expected_updated_at: '2000-01-01T00:00:00Z' },
    ]));
    expect(out).toMatchObject({ ok: false, code: 'P0001', message: `STALE:${siteKey}` });
    const row = await sql('select value from site_settings where key = $1', [seoKey]);
    expect(row.rows[0].value).toBe('a'); // first item rolled back too
  });

  it('a missing key → P0002', async () => {
    const out = await tryAs(user(adminId), call([{ key: 'seo.does_not_exist_x', value: 1, expected_updated_at: seoStamp }]));
    expect(out).toMatchObject({ ok: false, code: 'P0002' });
  });

  it('anon cannot call it; a signed-in user without a staff profile is refused', async () => {
    const anon = await tryAs(ANON, call([{ key: seoKey, value: 1, expected_updated_at: seoStamp }]));
    expect(anon.ok).toBe(false);
    expect(anon.code, anon.message).toBe('42501');
    const nobody = await createAuthUser({});
    await sql('delete from public.profiles where id = $1', [nobody]); // signed in, but no staff profile
    const none = await tryAs(user(nobody), call([{ key: seoKey, value: 1, expected_updated_at: seoStamp }]));
    expect(none.code, none.message ?? 'succeeded').toBe('42501');
  });

  it('rejects malformed input', async () => {
    expect((await tryAs(user(adminId), call([]))).code).toBe('22023');
    expect((await tryAs(user(adminId), call([{ key: seoKey, value: 1 }]))).code).toBe('22023');
  });
});
