import 'server-only';
import sharp from 'sharp';
import { fileTypeFromBuffer } from 'file-type';
import {
  MAX_INPUT_PIXELS,
  MAX_OUTPUT_WIDTH,
  MAX_UPLOAD_BYTES,
  UPLOAD_MESSAGES,
  WEBP_QUALITY,
  isAllowedImageType,
} from './rules';

/**
 * Image pipeline (M-02, M-03, M-04). The real type comes from the file's magic bytes; the file
 * name and the browser's Content-Type are never trusted.
 */

export class UploadRejected extends Error {
  constructor(
    public code: 'TOO_LARGE' | 'EMPTY' | 'BAD_TYPE' | 'UNREADABLE',
    message: string,
  ) {
    super(message);
  }
}

/** Detected MIME type from magic bytes, or null when it is not a recognised format. */
export async function detectImageType(bytes: Uint8Array): Promise<string | null> {
  const result = await fileTypeFromBuffer(bytes);
  return result?.mime ?? null;
}

export async function assertAllowedImage(bytes: Uint8Array): Promise<void> {
  if (bytes.byteLength === 0) throw new UploadRejected('EMPTY', UPLOAD_MESSAGES.empty);
  if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new UploadRejected('TOO_LARGE', UPLOAD_MESSAGES.tooLarge);
  const mime = await detectImageType(bytes);
  if (!isAllowedImageType(mime ?? undefined)) throw new UploadRejected('BAD_TYPE', UPLOAD_MESSAGES.badType);
}

export type ProcessedImage = { data: Buffer; width: number; height: number; bytes: number };

/**
 * EXIF-orient, cap at 2000px wide (never enlarge), encode WebP q80. sharp drops all metadata
 * (EXIF, GPS, ICC, XMP) unless keepMetadata/withMetadata is called, which we never do.
 */
export async function processImage(bytes: Uint8Array): Promise<ProcessedImage> {
  await assertAllowedImage(bytes);
  try {
    const { data, info } = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
      .rotate()
      .resize({ width: MAX_OUTPUT_WIDTH, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height, bytes: info.size };
  } catch {
    throw new UploadRejected('UNREADABLE', UPLOAD_MESSAGES.unreadable);
  }
}
