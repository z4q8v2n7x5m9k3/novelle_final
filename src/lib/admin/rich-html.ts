import 'server-only';
import { countImagesWithoutAlt, htmlToText, listImages, sanitizeHtml } from '@/lib/sanitize';

/**
 * Shared rules for every rich-text field staff can edit (blog body, course overview, module
 * descriptions, FAQ answers): sanitise (B-15), every image needs alt text and must come from the
 * media library or the site's own /public assets (B-10, M-01).
 */

export function mediaBase(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return url ? `${url.replace(/\/+$/, '')}/storage/v1/object/public/media/` : null;
}

export type CheckedHtml = { html: string; text: string; error: string | null };

export function checkRichHtml(raw: string, { required = false, label = 'This field' }: { required?: boolean; label?: string } = {}): CheckedHtml {
  const html = sanitizeHtml(raw);
  const text = htmlToText(html);
  if (required && !text && !/<(img|iframe)\b/.test(html)) return { html, text, error: `${label} is required` };

  const missingAlt = countImagesWithoutAlt(html);
  if (missingAlt > 0) {
    return {
      html,
      text,
      error: `Every image needs alt text: ${missingAlt} ${missingAlt === 1 ? 'image is' : 'images are'} missing it. Click the image, then the image button, and fill in "Alternative description".`,
    };
  }
  const base = mediaBase();
  const foreign = listImages(html).filter((img) => !img.src.startsWith('/') && !(base && img.src.startsWith(base)));
  if (foreign.length > 0) {
    return { html, text, error: 'Images must be uploaded through the media library. Remove pasted or external images and insert them again.' };
  }
  return { html, text, error: null };
}
