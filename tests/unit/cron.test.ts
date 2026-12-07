import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: () => ({ rpc }) }));

const { GET } = await import('@/app/api/cron/daily/route');
const call = (authorization?: string) =>
  GET(new NextRequest('http://localhost/api/cron/daily', { headers: authorization ? { authorization } : {} }));

describe('/api/cron/daily', () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ data: 3, error: null });
    vi.stubEnv('CRON_SECRET', 'test-secret');
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, 'Bearer wrong', 'test-secret', 'Bearer ', 'Bearer test-secret2'])('refuses %s', async (header) => {
    expect((await call(header)).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('refuses everything while no secret is configured', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await call('Bearer ')).status).toBe(401);
    expect((await call('Bearer undefined')).status).toBe(401);
  });

  it('runs the maintenance job once', async () => {
    const res = await call('Bearer test-secret');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, rateLimitsDeleted: 3 });
    expect(rpc.mock.calls).toEqual([['daily_maintenance']]);
  });

  it('answers a clean 500 when the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: 'secret detail' } });
    const res = await call('Bearer test-secret');
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('secret detail');
  });
});
