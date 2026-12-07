/**
 * fetch with a deadline for every server-side Supabase call (DECISIONS #97): a stalled connection
 * becomes an ordinary error, which the routes already answer as clean JSON, instead of a request
 * that never ends. File transfers (Storage) get longer.
 */
export const SUPABASE_TIMEOUT_MS = 15_000;
export const STORAGE_TIMEOUT_MS = 60_000;

export function supabaseFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const deadline = AbortSignal.timeout(url.includes('/storage/v1/') ? STORAGE_TIMEOUT_MS : SUPABASE_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
  return fetch(input, { ...init, signal });
}
