/** Saving from the admin editors with a deadline, so a save can never hang silently (DECISIONS #97). */
export const SAVE_TIMEOUT_MS = 20_000;
export const SAVE_TIMEOUT_MESSAGE = 'Save is taking too long — your changes are kept, try again.';
export const SAVE_OFFLINE_MESSAGE = 'Could not reach the server. Your changes are kept, try again.';

/** Parsed JSON body: each editor narrows the fields it reads. */
 
export type SaveResult = { res: Response; data: any };

/** Sends JSON; rejects when the whole exchange (headers and body) takes longer than the deadline. */
export async function saveRequest(url: string, method: string, body: unknown, timeoutMs = SAVE_TIMEOUT_MS): Promise<SaveResult> {
  const signal = AbortSignal.timeout(timeoutMs);
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  const data = await res.json().catch((err: unknown) => {
    if (signal.aborted) throw err;
    return {};
  });
  return { res, data };
}

/** The message for a save that threw (deadline or network). */
export function saveErrorMessage(err: unknown): string {
  const name = err instanceof Error || err instanceof DOMException ? err.name : '';
  return name === 'TimeoutError' || name === 'AbortError' ? SAVE_TIMEOUT_MESSAGE : SAVE_OFFLINE_MESSAGE;
}
