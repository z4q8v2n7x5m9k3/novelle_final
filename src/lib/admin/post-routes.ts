import 'server-only';
import type { NextRequest } from 'next/server';
import { jsonError, serverError } from '@/lib/api/json';
import { PostError } from './posts';

/** Shared helpers for the /api/admin/posts handlers. */

export function postErrorResponse(err: unknown) {
  if (err instanceof PostError) {
    return jsonError(err.status, err.message, err.code, err.fieldErrors ? { fieldErrors: err.fieldErrors } : undefined);
  }
  return serverError(err);
}

export function validation(fieldErrors: Record<string, string>) {
  const first = Object.values(fieldErrors)[0] ?? 'Some fields need attention.';
  return jsonError(400, first, 'VALIDATION', { fieldErrors });
}

/** Body: { post: {...editor fields}, expected_updated_at?: string | null }. JSON only (CSRF). */
export async function readBody(req: NextRequest) {
  const type = req.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('application/json')) {
    return { ok: false as const, response: jsonError(415, 'Send JSON (Content-Type: application/json).', 'UNSUPPORTED_MEDIA_TYPE') };
  }
  try {
    const data = (await req.json()) as { post?: unknown; expected_updated_at?: unknown };
    if (!data || typeof data !== 'object') throw new Error('not an object');
    return { ok: true as const, data: { post: data.post ?? {}, expected_updated_at: typeof data.expected_updated_at === 'string' ? data.expected_updated_at : null } };
  } catch {
    return { ok: false as const, response: jsonError(400, 'The request body is not valid JSON.', 'BAD_JSON') };
  }
}
