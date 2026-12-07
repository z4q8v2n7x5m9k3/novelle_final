import type { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { consumeLimits } from '@/lib/auth/rate-limit';
import { LIMITS, retryMessage } from '@/lib/auth/rate-limit-policy';
import { jsonError, jsonOk, serverError } from '@/lib/api/json';
import { MediaError, listMedia, uploadMedia } from '@/lib/admin/media';
import { UploadRejected } from '@/lib/media/process';
import { MAX_UPLOAD_BYTES, UPLOAD_MESSAGES } from '@/lib/media/rules';

/** M-01..M-04: media library list and server-only upload. Staff only. */

export async function GET(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  try {
    return jsonOk(await listMedia(auth.session.supabase, { q: sp.get('q') ?? '', page: Number(sp.get('page') ?? 1) || 1 }));
  } catch (err) {
    if (err instanceof MediaError) return jsonError(err.status, err.message, err.code);
    return serverError(err);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;

  const type = req.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('multipart/form-data')) {
    return jsonError(415, 'Send the image as multipart/form-data with a "file" field.', 'UNSUPPORTED_MEDIA_TYPE');
  }
  // Reject obviously oversized bodies before buffering them.
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) {
    return jsonError(400, UPLOAD_MESSAGES.tooLarge, 'TOO_LARGE', { fieldErrors: { file: UPLOAD_MESSAGES.tooLarge } });
  }

  const limit = await consumeLimits([{ rule: LIMITS.mediaUpload, subject: auth.session.user.id }]);
  if (!limit.ok) return jsonError(429, retryMessage(limit.retryAfterSeconds), 'RATE_LIMITED');

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError(400, 'The upload could not be read.', 'BAD_FORM');
  }
  const file = form.get('file');
  if (!(file instanceof File)) {
    return jsonError(400, 'Choose an image to upload.', 'VALIDATION', { fieldErrors: { file: 'Choose an image to upload.' } });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return jsonError(400, UPLOAD_MESSAGES.tooLarge, 'TOO_LARGE', { fieldErrors: { file: UPLOAD_MESSAGES.tooLarge } });
  }
  const rawAlt = form.get('alt');
  const alt = typeof rawAlt === 'string' && rawAlt.trim() ? rawAlt.trim().slice(0, 300) : null;

  try {
    const media = await uploadMedia(auth.session.supabase, {
      bytes: new Uint8Array(await file.arrayBuffer()),
      originalName: file.name || 'image',
      alt,
      userId: auth.session.user.id,
    });
    return jsonOk(media, 201);
  } catch (err) {
    if (err instanceof UploadRejected) return jsonError(400, err.message, err.code, { fieldErrors: { file: err.message } });
    if (err instanceof MediaError) return jsonError(err.status, err.message, err.code);
    return serverError(err);
  }
}
