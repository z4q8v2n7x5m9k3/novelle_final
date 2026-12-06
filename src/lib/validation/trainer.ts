import { z } from 'zod';
import { optionalImageUrl, optionalText, requireAltWhenImage, requiredText, slugSchema } from './common';

/** Trainer (C-05). */
export const trainerInputSchema = z
  .object({
    name: requiredText('Name', 120),
    slug: slugSchema,
    credentials: optionalText(200),
    bio: optionalText(4000),
    photo_url: optionalImageUrl,
    photo_alt: optionalText(300),
  })
  .superRefine(requireAltWhenImage('photo_url', 'photo_alt'));

export type TrainerInput = z.infer<typeof trainerInputSchema>;
