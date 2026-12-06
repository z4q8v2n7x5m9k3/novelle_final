import type { CourseCardData } from '@/components/course/CourseCard';

/** Only the fields the course card shows (keeps the client payload small). */
export function toCardData(c: CourseCardData): CourseCardData {
  return {
    slug: c.slug,
    title: c.title,
    title_ar: c.title_ar,
    tagline: c.tagline,
    eligibility: c.eligibility,
    hero_image_url: c.hero_image_url,
    hero_image_alt: c.hero_image_alt,
    badge: c.badge,
    availability: c.availability,
    category: c.category,
  };
}
