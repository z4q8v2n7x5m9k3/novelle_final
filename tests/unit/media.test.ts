// @vitest-environment node
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { UploadRejected, assertAllowedImage, detectImageType, processImage } from '@/lib/media/process';
import { MAX_UPLOAD_BYTES, UPLOAD_MESSAGES, isAllowedImageType, safeFileSlug, storagePathFor } from '@/lib/media/rules';

/** M-02..M-04: magic-byte checks and the sharp pipeline, on real generated images. */

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#c08040' } });

async function rejectionOf(bytes: Uint8Array): Promise<UploadRejected> {
  try {
    await processImage(bytes);
  } catch (err) {
    if (err instanceof UploadRejected) return err;
    throw err;
  }
  throw new Error('expected the upload to be rejected');
}

describe('magic bytes (M-03)', () => {
  it('detects jpeg, png and webp from content, not from the name', async () => {
    expect(await detectImageType(await solid(10, 10).jpeg().toBuffer())).toBe('image/jpeg');
    expect(await detectImageType(await solid(10, 10).png().toBuffer())).toBe('image/png');
    expect(await detectImageType(await solid(10, 10).webp().toBuffer())).toBe('image/webp');
  });

  it('rejects an .exe renamed to .png', async () => {
    const exe = Buffer.concat([Buffer.from('MZ\x90\x00\x03\x00\x00\x00', 'binary'), Buffer.alloc(512, 1)]);
    const err = await rejectionOf(exe);
    expect(err.code).toBe('BAD_TYPE');
  });

  it('rejects HTML pretending to be an image', async () => {
    const err = await rejectionOf(Buffer.from('<!doctype html><script>alert(1)</script>'));
    expect(err.code).toBe('BAD_TYPE');
  });

  it('rejects SVG, GIF and PDF with the clear message', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>');
    const gif = await solid(10, 10).gif().toBuffer();
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
    for (const bytes of [svg, gif, pdf]) {
      const err = await rejectionOf(bytes);
      expect(err.code).toBe('BAD_TYPE');
      expect(err.message).toBe(UPLOAD_MESSAGES.badType);
    }
    expect(UPLOAD_MESSAGES.badType).toMatch(/SVG/);
    expect(UPLOAD_MESSAGES.badType).toMatch(/HEIC/);
  });

  it('rejects empty and over-8 MB files before decoding', async () => {
    await expect(assertAllowedImage(new Uint8Array())).rejects.toMatchObject({ code: 'EMPTY' });
    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1024 * 1024); // 9 MB
    big.set(await solid(10, 10).png().toBuffer());
    await expect(assertAllowedImage(big)).rejects.toMatchObject({ code: 'TOO_LARGE', message: UPLOAD_MESSAGES.tooLarge });
  });

  it('only allows the three types', () => {
    expect(isAllowedImageType('image/png')).toBe(true);
    expect(isAllowedImageType('image/svg+xml')).toBe(false);
    expect(isAllowedImageType('image/heic')).toBe(false);
    expect(isAllowedImageType(undefined)).toBe(false);
  });
});

describe('sharp pipeline (M-02, M-04)', () => {
  it('PNG with EXIF GPS becomes WebP, at most 2000px wide, with no metadata', async () => {
    const input = await solid(3000, 1500)
      .png()
      .withExif({ IFD0: { Copyright: 'Test' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '25/1 12/1 0/1' } })
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const out = await processImage(input);
    const meta = await sharp(out.data).metadata();
    expect(meta.format).toBe('webp');
    expect(out.width).toBe(2000);
    expect(out.height).toBe(1000);
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(out.bytes).toBe(out.data.byteLength);
  });

  it('never enlarges small images', async () => {
    const out = await processImage(await solid(640, 480).jpeg().toBuffer());
    expect([out.width, out.height]).toEqual([640, 480]);
  });

  it('applies EXIF orientation before stripping it', async () => {
    // Orientation 6 = rotate 90° clockwise: a 400x200 image displays as 200x400.
    const input = await solid(400, 200).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const out = await processImage(input);
    expect([out.width, out.height]).toEqual([200, 400]);
  });

  it('refuses decompression bombs (pixel limit)', async () => {
    const huge = await sharp({ create: { width: 8000, height: 6000, channels: 3, background: '#000' } }).png({ compressionLevel: 9 }).toBuffer();
    expect(huge.byteLength).toBeLessThan(MAX_UPLOAD_BYTES);
    const err = await rejectionOf(huge);
    expect(err.code).toBe('UNREADABLE');
  });

  it('refuses a truncated image', async () => {
    const png = await solid(200, 200).png().toBuffer();
    const err = await rejectionOf(png.subarray(0, 120));
    expect(['UNREADABLE', 'BAD_TYPE']).toContain(err.code);
  });
});

describe('storage paths (M-02)', () => {
  it('builds media/YYYY/MM/<uuid>-<slug>.webp in UTC', () => {
    const id = '0b9f6a52-1f43-4e8f-9f3a-5d6c7e8f9a0b';
    expect(storagePathFor('Café Laser Photo (1).PNG', id, new Date('2026-12-31T22:30:00Z'))).toBe(
      `2026/12/${id}-cafe-laser-photo-1.webp`,
    );
  });

  it('falls back to "image" for names with nothing usable', () => {
    expect(safeFileSlug('???.jpg')).toBe('image');
    expect(safeFileSlug('../../etc/passwd')).not.toContain('/');
  });
});
