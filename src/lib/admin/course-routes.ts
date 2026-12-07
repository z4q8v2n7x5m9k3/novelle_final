import 'server-only';
import type { NextRequest } from 'next/server';
import { jsonError, serverError } from '@/lib/api/json';
import { CourseError, isUuid } from './courses';

/** Shared helpers for the /api/admin/courses handlers. */

export function courseErrorResponse(err: unknown) {
  if (err instanceof CourseError) {
    return jsonError(err.status, err.message, err.code, err.fieldErrors ? { fieldErrors: err.fieldErrors } : undefined);
  }
  return serverError(err);
}

export function courseValidation(fieldErrors: Record<string, string>) {
  const first = Object.values(fieldErrors)[0] ?? 'Some fields need attention.';
  return jsonError(400, first, 'VALIDATION', { fieldErrors });
}

export function notFound() {
  return jsonError(404, 'That course no longer exists.', 'NOT_FOUND');
}

export async function courseId(ctx: { params: Promise<{ id: string }> }): Promise<string | null> {
  const id = (await ctx.params).id;
  return isUuid(id) ? id : null;
}

/** JSON body (CSRF: forms cannot send application/json cross-site without a preflight). */
export async function readCourseBody(req: NextRequest): Promise<
  { ok: true; data: Record<string, unknown> } | { ok: false; response: ReturnType<typeof jsonError> }
> {
  const type = req.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('application/json')) {
    return { ok: false, response: jsonError(415, 'Send JSON (Content-Type: application/json).', 'UNSUPPORTED_MEDIA_TYPE') };
  }
  try {
    const data = (await req.json()) as unknown;
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not an object');
    return { ok: true, data: data as Record<string, unknown> };
  } catch {
    return { ok: false, response: jsonError(400, 'The request body is not valid JSON.', 'BAD_JSON') };
  }
}

export function expectedFrom(data: Record<string, unknown>): string | null {
  return typeof data.expected_updated_at === 'string' ? data.expected_updated_at : null;
}
