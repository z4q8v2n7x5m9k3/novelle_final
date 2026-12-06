'use client';

import { MAX_UPLOAD_BYTES, UPLOAD_MESSAGES, isAllowedImageType } from './rules';

/**
 * Browser side of the upload (M-02). The server re-checks everything (magic bytes, size,
 * sharp). Two client steps exist only for a clear message and for hosting limits:
 *   1. Files over 8 MB, or of another type, are refused before sending.
 *   2. Files over 4 MB are re-encoded in the browser (JPEG, max 2000px wide) before sending,
 *      because Vercel limits a function request body to about 4.5 MB (DECISIONS #50).
 */
export const PRE_SHRINK_ABOVE_BYTES = 4 * 1024 * 1024;

export type UploadedMedia = { id: string; url: string; width: number | null; height: number | null; alt: string | null; name: string };

export function clientRejection(file: File): string | null {
  if (file.size > MAX_UPLOAD_BYTES) return UPLOAD_MESSAGES.tooLarge;
  if (file.type && !isAllowedImageType(file.type)) return UPLOAD_MESSAGES.badType;
  return null;
}

async function preShrink(file: File): Promise<File> {
  if (file.size <= PRE_SHRINK_ABOVE_BYTES || typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 2000 / bitmap.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

/** POSTs to /api/admin/media with progress (0–1). Rejects with a user-facing message. */
export async function uploadImage(
  file: File,
  opts: { alt?: string; onProgress?: (fraction: number) => void } = {},
): Promise<UploadedMedia> {
  const rejection = clientRejection(file);
  if (rejection) throw new Error(rejection);
  const toSend = await preShrink(file);

  const form = new FormData();
  form.append('file', toSend, file.name);
  if (opts.alt) form.append('alt', opts.alt);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/media');
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new Error('The upload failed. Check your connection and try again.'));
    xhr.onload = () => {
      const body = (xhr.response ?? {}) as Partial<UploadedMedia> & { error?: string };
      if (xhr.status === 201 && body.id && body.url) {
        opts.onProgress?.(1);
        resolve(body as UploadedMedia);
      } else {
        reject(new Error(body.error ?? 'The upload failed. Please try again.'));
      }
    };
    xhr.send(form);
  });
}
