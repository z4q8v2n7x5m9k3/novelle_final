import { NextResponse, type NextRequest } from 'next/server';
import type { z } from 'zod';

/**
 * Admin API helpers. Mutations must be `application/json`: HTML forms cannot send that
 * cross-site without a CORS preflight, which (with SameSite=Lax cookies) closes the CSRF gap.
 */
export function jsonError(status: number, error: string, code?: string) {
  return NextResponse.json({ error, ...(code ? { code } : {}) }, { status, headers: { 'Cache-Control': 'no-store' } });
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
    return { ok: false, response: jsonError(400, parsed.error.issues[0]?.message ?? 'Invalid request.', 'VALIDATION') };
  }
  return { ok: true, data: parsed.data };
}
