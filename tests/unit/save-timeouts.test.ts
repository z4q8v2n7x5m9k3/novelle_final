import { afterEach, describe, expect, it, vi } from 'vitest';
import { SAVE_OFFLINE_MESSAGE, SAVE_TIMEOUT_MESSAGE, saveErrorMessage, saveRequest } from '@/components/admin/saveRequest';
import { STORAGE_TIMEOUT_MS, SUPABASE_TIMEOUT_MS, supabaseFetch } from '@/lib/supabase/timeout';

/** A server that never answers: settles only when the caller's signal aborts. */
const stalled = (_url: unknown, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('saves never hang silently (DECISIONS #97)', () => {
  it('a stalled save rejects at the deadline with the "kept, try again" message', async () => {
    vi.stubGlobal('fetch', vi.fn(stalled));
    const err = await saveRequest('/x', 'PATCH', { a: 1 }, 20).then(() => null, (e: unknown) => e);
    expect(saveErrorMessage(err)).toBe(SAVE_TIMEOUT_MESSAGE);
  });

  it('a network failure gives the offline message', () => {
    expect(saveErrorMessage(new TypeError('Failed to fetch'))).toBe(SAVE_OFFLINE_MESSAGE);
  });

  it('returns the parsed body, or {} when it is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { status: 500 })));
    const { res, data } = await saveRequest('/x', 'POST', {});
    expect([res.status, data]).toEqual([500, {}]);
  });

  it('every Supabase call carries a deadline (longer for file storage) and honours the caller’s signal', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    vi.stubGlobal('fetch', vi.fn(stalled));
    const own = new AbortController();
    const pending = [
      supabaseFetch('https://p.supabase.co/rest/v1/posts', { signal: own.signal }),
      supabaseFetch(new URL('https://p.supabase.co/storage/v1/object/media/a.webp'), { signal: own.signal }),
    ];
    own.abort();
    for (const p of pending) await expect(p).rejects.toBeTruthy();
    expect(timeout.mock.calls.map((c) => c[0])).toEqual([SUPABASE_TIMEOUT_MS, STORAGE_TIMEOUT_MS]);
  });
});
