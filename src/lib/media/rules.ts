/**
 * Upload rules (M-02, M-03). Pure, shared by the server route, the admin UI and unit tests.
 */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_OUTPUT_WIDTH = 2000;
export const WEBP_QUALITY = 80;
/** Decompression-bomb guard: refuse anything above ~40 megapixels before decoding. */
export const MAX_INPUT_PIXELS = 40_000_000;

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];
export const ALLOWED_EXTENSIONS_LABEL = 'JPG, PNG or WebP';
export const ACCEPT_ATTRIBUTE = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';

export const UPLOAD_MESSAGES = {
  tooLarge: `This file is larger than 8 MB. Please upload a ${ALLOWED_EXTENSIONS_LABEL} image up to 8 MB.`,
  empty: 'The file is empty.',
  badType: `This file type is not allowed. Please upload a ${ALLOWED_EXTENSIONS_LABEL} image (SVG, GIF, HEIC and PDF are not accepted).`,
  unreadable: 'This image could not be processed. It may be damaged or too large in pixels; try exporting it again as JPG or PNG.',
} as const;

export function isAllowedImageType(mime: string | undefined): mime is AllowedImageType {
  return ALLOWED_IMAGE_TYPES.includes(mime as AllowedImageType);
}

/** Lowercase a–z0–9 slug of the original file name (without extension), max 60 chars. */
export function safeFileSlug(originalName: string): string {
  const base = originalName.replace(/\.[^.]*$/, '');
  const slug = base
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || 'image';
}

/** media/YYYY/MM/<uuid>-<slug>.webp, in UTC. The bucket is `media`, so the object path omits it. */
export function storagePathFor(originalName: string, id: string, now: Date = new Date()): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${yyyy}/${mm}/${id}-${safeFileSlug(originalName)}.webp`;
}
