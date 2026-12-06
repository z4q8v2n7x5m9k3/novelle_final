import { SEO_LIMITS } from '@/lib/validation/common';
import { siteUrl, truncate } from './post';

/**
 * Course SEO (C-13, S-01, S-02, S-07, S-08, S-10). Pure functions shared by the editor preview,
 * generateMetadata and the JSON-LD on /courses/[slug]. Blank SEO fields fall back to the title
 * and the tagline (then the overview text); the canonical defaults to the course's own URL.
 */

export type CourseSeoSource = {
  title: string;
  slug: string;
  tagline?: string | null;
  overview_text?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  canonical_url?: string | null;
  robots_index?: boolean | null;
  robots_follow?: boolean | null;
};

export function coursePath(slug: string): string {
  return `/courses/${slug}`;
}

export function courseSeoTitle(c: CourseSeoSource): string {
  return c.seo_title?.trim() || c.title.trim();
}

export function courseSeoDescription(c: CourseSeoSource): string {
  const own = c.seo_description?.trim();
  if (own) return own;
  const tagline = c.tagline?.trim();
  if (tagline) return truncate(tagline, SEO_LIMITS.description.max);
  return truncate(c.overview_text ?? '', SEO_LIMITS.description.max);
}

export function courseCanonicalUrl(c: CourseSeoSource, base: string = siteUrl()): string {
  return c.canonical_url?.trim() || `${base}${coursePath(c.slug)}`;
}

/**
 * A price for schema.org Offer, only when the fee text clearly states one amount in AED, e.g.
 * "AED 3,500", "3500 AED", "AED 3,500 + VAT". Ranges, "from", several amounts or other currencies
 * return null, and then no Offer is emitted (never a guessed price).
 */
export function parseFee(fees: string | null | undefined): { price: string; currency: 'AED' } | null {
  const text = (fees ?? '').trim();
  if (!text || /\b(from|starting|up to|per|each|monthly|instal)/i.test(text)) return null;
  const amounts = text.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  if (amounts.length !== 1 || /[-–]\s*\d/.test(text)) return null;
  if (!/\b(AED|Dhs?|dirhams?)\b/i.test(text)) return null;
  if (/\b(USD|EUR|GBP|\$|€|£)/i.test(text)) return null;
  const value = Number(amounts[0].replace(/,/g, ''));
  if (!Number.isFinite(value) || value <= 0) return null;
  return { price: value.toFixed(2).replace(/\.00$/, ''), currency: 'AED' };
}

export type CourseJsonLdInput = {
  title: string;
  slug: string;
  description: string;
  image: string | null;
  fees: string | null;
  duration: string | null;
  batches: { label: string; start_date: string; end_date: string | null; schedule_note?: string | null }[];
  faqs: { question: string; answer_text: string }[];
};

type JsonLd = Record<string, unknown>;

const ORGANIZATION = (base: string): JsonLd => ({
  '@type': 'Organization',
  name: 'Al Novelle',
  url: `${base}/`,
  logo: `${base}/icon.png`,
});

/** Course (S-07) with hasCourseInstance per upcoming batch; offers only for a clear AED fee. */
export function courseJsonLd(c: CourseJsonLdInput, base: string = siteUrl()): JsonLd {
  const url = `${base}${coursePath(c.slug)}`;
  const offer = parseFee(c.fees);
  const data: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: c.title,
    description: c.description,
    url,
    provider: ORGANIZATION(base),
  };
  if (c.image) data.image = new URL(c.image, base).toString();
  if (c.batches.length > 0) {
    data.hasCourseInstance = c.batches.map((b) => {
      const instance: JsonLd = {
        '@type': 'CourseInstance',
        name: b.label,
        courseMode: 'Onsite',
        startDate: b.start_date,
        location: { '@type': 'Place', name: 'Al Novelle', address: { '@type': 'PostalAddress', addressLocality: 'Abu Dhabi', addressCountry: 'AE' } },
      };
      if (b.end_date) instance.endDate = b.end_date;
      return instance;
    });
  }
  if (offer) {
    data.offers = {
      '@type': 'Offer',
      price: offer.price,
      priceCurrency: offer.currency,
      category: 'Paid',
      url,
    };
  }
  return data;
}

export function courseBreadcrumbJsonLd(c: { title: string; slug: string }, base: string = siteUrl()): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Courses', item: `${base}/courses` },
      { '@type': 'ListItem', position: 3, name: c.title, item: `${base}${coursePath(c.slug)}` },
    ],
  };
}

/** FAQPage only when the page shows FAQs (S-10); questions match the visible ones. */
export function faqPageJsonLd(faqs: { question: string; answer_text: string }[]): JsonLd | null {
  if (faqs.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer_text } })),
  };
}

/** All JSON-LD blocks for a course page, in output order. */
export function coursePageJsonLd(c: CourseJsonLdInput, base: string = siteUrl()): JsonLd[] {
  const blocks = [courseJsonLd(c, base), courseBreadcrumbJsonLd(c, base)];
  const faq = faqPageJsonLd(c.faqs);
  if (faq) blocks.push(faq);
  return blocks;
}

/** JSON-LD must never close its own <script>: escape "<". */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
