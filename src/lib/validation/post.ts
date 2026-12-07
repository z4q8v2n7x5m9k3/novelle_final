import { z } from 'zod';
import {
  optionalImageUrl,
  optionalText,
  publishStatusSchema,
  requireAltWhenImage,
  requiredText,
  seoFieldsSchema,
  slugSchema,
  timestampSchema,
  uuidSchema,
} from './common';

/**
 * Article input (B-01, B-02, B-05, B-11, B-12, S-01, S-02).
 * content_html must still be passed through sanitizeHtml() before storage (B-15).
 */
export const postInputSchema = z
  .object({
    title: requiredText('Title', 200),
    slug: slugSchema,
    excerpt: optionalText(1000),
    content_html: z.string().trim().min(1, 'Body is required').max(500_000),
    featured_image_url: optionalImageUrl,
    featured_image_alt: optionalText(300),
    author_id: uuidSchema.nullish().transform((v) => v ?? null),
    status: publishStatusSchema.default('draft'),
    published_at: timestampSchema.nullish().transform((v) => v ?? null),
    read_time: optionalText(40),
    category_ids: z.array(uuidSchema).max(20).default([]),
    tag_ids: z.array(uuidSchema).max(50).default([]),
  })
  .extend(seoFieldsSchema.shape)
  .superRefine(requireAltWhenImage('featured_image_url', 'featured_image_alt'))
  .superRefine(requireAltWhenImage('og_image_url', 'og_image_alt'));

export type PostInput = z.infer<typeof postInputSchema>;
