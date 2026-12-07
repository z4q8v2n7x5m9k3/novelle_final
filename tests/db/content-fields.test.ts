/** Migration 20261207000200: drafts with a date, social image alt, exact settings restore (B-11, C-13, D-06). */
import { expect, it } from 'vitest';
import { SERVICE, createAuthUser, describeDb, getPool, sql, tryAs, uniq, user } from './support/db';

describeDb('content fields', () => {
  it('unpublished_at: null for a dated draft, set when a live post is unpublished, cleared on publish', async () => {
    const slug = uniq('unpub');
    const at = async (set: string) => (await sql(`update posts set ${set} where slug = $1 returning unpublished_at`, [slug])).rows[0].unpublished_at;
    await sql(`insert into posts (title, slug) values ('P', $1)`, [slug]);
    expect(await at(`published_at = now() - interval '9 days'`)).toBeNull();
    expect(await at(`status = 'published', published_at = now() + interval '1 day'`)).toBeNull();
    expect(await at(`status = 'draft'`)).toBeNull(); // scheduled, never public
    expect(await at(`status = 'published', published_at = now() - interval '1 day'`)).toBeNull();
    expect(await at(`status = 'draft'`)).not.toBeNull();
    expect(await at(`title = 'P2', unpublished_at = null`)).not.toBeNull(); // only the trigger controls it
    expect(await at(`status = 'published'`)).toBeNull();
    await sql('delete from posts where slug = $1', [slug]);
  });

  it.each(['posts', 'courses'])('%s: a social image needs alt text', async (table) => {
    await expect(sql(`insert into ${table} (title, slug, og_image_url) values ('X', $1, '/x.png')`, [uniq('og')])).rejects.toThrow(/og_alt_required/);
  });

  it('site_settings.updated_at: staff never control it; the service role can restore it exactly', async () => {
    const admin = await createAuthUser({ appMeta: { role: 'admin' } });
    const key = `contact.${uniq('k').replace(/-/g, '_')}`;
    await sql(`insert into site_settings (key, value) values ($1, '"v"')`, [key]);
    const stamp = '2026-01-02T03:04:05.678Z';
    const text = `update site_settings set value = '"w"', updated_at = $2 where key = $1 returning updated_at`;
    const staff = await tryAs(user(admin), text, [key, stamp]);
    expect((staff.rows[0].updated_at as Date).toISOString()).not.toBe(stamp);
    const trusted = await tryAs(SERVICE, text, [key, stamp]);
    expect((trusted.rows[0].updated_at as Date).toISOString()).toBe(stamp);
    await getPool().query('delete from site_settings where key = $1', [key]);
  });
});
