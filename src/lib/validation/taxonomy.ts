import { z } from 'zod';
import { optionalImageUrl, optionalText, requireAltWhenImage, requiredText, slugSchema } from './common';

export const authorInputSchema = z
  .object({
    name: requiredText('Name', 120),
    slug: slugSchema,
    bio: optionalText(2000),
    photo_url: optionalImageUrl,
    photo_alt: optionalText(300),
  })
  .superRefine(requireAltWhenImage('photo_url', 'photo_alt'));

export const categoryInputSchema = z.object({
  name: requiredText('Name', 80),
  slug: slugSchema,
});

export const tagInputSchema = z.object({
  name: requiredText('Name', 80),
  slug: slugSchema,
});

export type AuthorInput = z.infer<typeof authorInputSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type TagInput = z.infer<typeof tagInputSchema>;
