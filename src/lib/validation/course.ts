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

/** Maximum published courses (C-11). Enforced again by the courses_publish_limit trigger. */
export const MAX_PUBLISHED_COURSES = 16;

/** Curriculum module (C-06). Array order = position. */
export const courseModuleSchema = z.object({
  id: uuidSchema.optional(),
  title: requiredText('Module title', 200),
  description_html: z.string().trim().max(50_000).default(''),
});

/** Course FAQ (C-07). Array order = position. */
export const courseFaqSchema = z.object({
  id: uuidSchema.optional(),
  question: requiredText('Question', 300),
  answer_html: z.string().trim().min(1, 'Answer is required').max(20_000),
});

const isoDate = (label: string) => z.iso.date({ error: `${label} must be a valid date` });
const blankToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

/** Batch schedule (C-04). Dates are calendar days in Abu Dhabi ("YYYY-MM-DD"). */
export const courseBatchSchema = z
  .object({
    id: uuidSchema.optional(),
    label: requiredText('Batch label', 120),
    start_date: z.preprocess((v) => (v === '' ? undefined : v), isoDate('Start date').optional()).refine((v) => Boolean(v), 'Start date is required').transform((v) => v as string),
    end_date: z.preprocess(blankToNull, isoDate('End date').nullish()).transform((v) => v ?? null),
    schedule_note: optionalText(500),
  })
  .refine((b) => !b.end_date || b.end_date >= b.start_date, {
    path: ['end_date'],
    message: 'End date must be on or after the start date',
  });

/**
 * Course input (C-02..C-07, C-09, C-13). HTML fields must be passed through sanitizeHtml()
 * before storage (B-15). Arrays are saved with positions 0..n-1 in one transaction.
 */
export const courseInputSchema = z
  .object({
    title: requiredText('Title', 200),
    slug: slugSchema,
    title_ar: optionalText(200),
    tagline: optionalText(500),
    overview_html: z.string().trim().max(200_000).default(''),
    hero_image_url: optionalImageUrl,
    hero_image_alt: optionalText(300),
    duration: optionalText(120),
    eligibility: optionalText(1000),
    certification: optionalText(300),
    fees: optionalText(200),
    category: optionalText(80),
    pill_label: optionalText(80),
    badge: optionalText(80),
    availability: optionalText(120),
    sort_order: z.number().int().min(0).default(0),
    status: publishStatusSchema.default('draft'),
    published_at: timestampSchema.nullish().transform((v) => v ?? null),
    trainer_ids: z.array(uuidSchema).max(10).default([]),
    modules: z.array(courseModuleSchema).max(100).default([]),
    faqs: z.array(courseFaqSchema).max(100).default([]),
    batches: z.array(courseBatchSchema).max(50).default([]),
  })
  .extend(seoFieldsSchema.shape)
  .superRefine(requireAltWhenImage('hero_image_url', 'hero_image_alt'))
  .superRefine(requireAltWhenImage('og_image_url', 'og_image_alt'));

/** Listing reorder (C-10): ids in the desired order. */
export const courseOrderSchema = z.array(uuidSchema).min(1).max(200);

export type CourseInput = z.infer<typeof courseInputSchema>;
export type CourseModuleInput = z.infer<typeof courseModuleSchema>;
export type CourseFaqInput = z.infer<typeof courseFaqSchema>;
export type CourseBatchInput = z.infer<typeof courseBatchSchema>;
