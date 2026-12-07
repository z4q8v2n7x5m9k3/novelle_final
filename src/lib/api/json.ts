import { unstable_rethrow } from 'next/navigation';
import { NextResponse, type NextRequest } from 'next/server';
import type { z } from 'zod';

/**
 * Admin API helpers. Mutations must be `application/json`: HTML forms cannot send that
 * cross-site without a CORS preflight, which (with SameSite=Lax cookies) closes the CSRF gap.
 */
export function jsonError(status: number, error: string, code?: string, extra?: Record<string, unknown>) {
  return NextResponse.json(
    { error, ...(code ? { code } : {}), ...(extra ?? {}) },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

/**
 * Unexpected error → the same JSON shape as every other API error, with no internal detail. The
 * cause goes to the server log. Next's own control-flow errors are passed on.
 */
export function serverError(err: unknown) {
  unstable_rethrow(err);
  console.error('[api] unexpected error', err);
  return jsonError(500, 'Something went wrong. Please try again.', 'SERVER_ERROR');
}

/** zod issues -> { field: message } (first message per field; nested paths joined with dots). */
export function fieldErrorsFrom(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join('.') || '_form';
    out[key] ??= issue.message;
  }
  return out;
}

export function validationError(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const fieldErrors = fieldErrorsFrom(issues);
  return jsonError(400, issues[0]?.message ?? 'Invalid request.', 'VALIDATION', { fieldErrors });
}

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function readJson<T extends z.ZodType>(
  req: NextRequest,
  schema: T,
): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: NextResponse }> {
  const type = req.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('application/json')) {
    return { ok: false, response: jsonError(415, 'Send JSON (Content-Type: application/json).', 'UNSUPPORTED_MEDIA_TYPE') };
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return { ok: false, response: jsonError(400, 'The request body is not valid JSON.', 'BAD_JSON') };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, response: validationError(parsed.error.issues) };
  }
  return { ok: true, data: parsed.data };
}
