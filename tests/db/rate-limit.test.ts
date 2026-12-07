/**
 * Rate limiter (P2, A-06): fixed window, service-role only, no client access to the table.
 */
import { expect, it } from 'vitest';
import { ANON, SERVICE, createAuthUser, describeDb, runAs, sql, tryAs, uniq, user } from './support/db';

// Hits must commit (tryAs always rolls back), so they go through runAs.
const hit = async (key: string, windowSeconds: number, max: number) => {
  try {
    const res = await runAs(SERVICE, 'select public.hit_rate_limit($1, $2, $3) as ok', [key, windowSeconds, max]);
    return { ok: true, rows: res.rows };
  } catch {
    return { ok: false, rows: [] as Record<string, unknown>[] };
  }
};

describeDb('rate limiter (A-06)', () => {
  it('allows max_hits in a window and blocks the next one', async () => {
    const key = uniq('rl-login');
    const results: boolean[] = [];
    for (let i = 0; i < 6; i++) results.push((await hit(key, 900, 5)).rows[0].ok);
    expect(results).toEqual([true, true, true, true, true, false]);
  });

  it('keys are independent', async () => {
    const a = uniq('rl-a');
    const b = uniq('rl-b');
    for (let i = 0; i < 3; i++) await hit(a, 3600, 3);
    expect((await hit(a, 3600, 3)).rows[0].ok).toBe(false);
    expect((await hit(b, 3600, 3)).rows[0].ok).toBe(true);
  });

  it('an expired window restarts the count', async () => {
    const key = uniq('rl-expire');
    for (let i = 0; i < 4; i++) await hit(key, 900, 3);
    expect((await hit(key, 900, 3)).rows[0].ok).toBe(false);
    await sql(`update private.rate_limits set window_start = now() - interval '16 minutes' where key = $1`, [key]);
    expect((await hit(key, 900, 3)).rows[0].ok).toBe(true);
    const row = await sql('select hits from private.rate_limits where key = $1', [key]);
    expect(row.rows[0].hits).toBe(1);
  });

  it('reports seconds until the window ends', async () => {
    const key = uniq('rl-retry');
    await hit(key, 900, 5);
    const out = await tryAs(SERVICE, 'select public.rate_limit_retry_after($1, 900) as s', [key]);
    expect(out.rows[0].s).toBeGreaterThan(890);
    expect(out.rows[0].s).toBeLessThanOrEqual(900);
    const none = await tryAs(SERVICE, 'select public.rate_limit_retry_after($1, 900) as s', [uniq('rl-none')]);
    expect(none.rows[0].s).toBe(0);
  });

  it('rejects invalid arguments', async () => {
    expect((await hit(uniq('rl-bad'), 0, 5)).ok).toBe(false);
    expect((await hit(uniq('rl-bad'), 60, 0)).ok).toBe(false);
  });

  it('is service-role only: anon and authenticated can neither call it nor read the table', async () => {
    const editorId = await createAuthUser({
      email: `${uniq('rl-editor')}@test.local`,
      appMeta: { role: 'content_editor' },
    });
    for (const actor of [ANON, user(editorId)]) {
      expect((await tryAs(actor, `select public.hit_rate_limit('x', 60, 5)`)).ok).toBe(false);
      expect((await tryAs(actor, `select public.rate_limit_retry_after('x', 60)`)).ok).toBe(false);
      expect((await tryAs(actor, 'select * from private.rate_limits')).ok).toBe(false);
    }
  });

  it('daily maintenance deletes windows older than 7 days, and only the service role can run it', async () => {
    const old = uniq('rl-old');
    const recent = uniq('rl-recent');
    await sql(
      `insert into private.rate_limits (key, window_start, hits) values ($1, now() - interval '8 days', 1), ($2, now() - interval '6 days', 1)`,
      [old, recent],
    );
    expect((await tryAs(ANON, 'select public.daily_maintenance()')).ok).toBe(false);
    const editorId = await createAuthUser({ email: `${uniq('rl-cron')}@test.local`, appMeta: { role: 'content_editor' } });
    expect((await tryAs(user(editorId), 'select public.daily_maintenance()')).ok).toBe(false);
    await runAs(SERVICE, 'select public.daily_maintenance()');
    const left = await sql('select key from private.rate_limits where key in ($1, $2)', [old, recent]);
    expect(left.rows).toEqual([{ key: recent }]);
  });
});
