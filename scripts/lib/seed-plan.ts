/**
 * Pure seed plan built from the content that exists in the repo today.
 * No I/O except reading the source files; validated with the same zod schemas the admin uses.
 */
import fs from 'node:fs';
import path from 'node:path';
import { COURSE_CATALOGUE } from '../../src/data/courses';
import { sanitizeHtml } from '../../src/lib/sanitize';
import {
  authorInputSchema,
  categoryInputSchema,
  courseInputSchema,
  parseSetting,
  postInputSchema,
  slugify,
  trainerInputSchema,
  type SettingsKey,
} from '../../src/lib/validation';
import { legacyMarkdownToHtml } from './legacy-markdown';

const ROOT = path.resolve(__dirname, '..', '..');

type LegacyBlog = {
  id: string;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  coverImage: string;
  author: string;
  date: string;
  readTime: string;
  content: string;
  published: boolean;
};

type ContentJson = {
  brandName: string;
  phone: string;
  email: string;
  address: string;
  legalName?: string;
  tradeLicence?: string;
};

export type SeedAuthor = { slug: string; name: string; bio: string | null; photo_url: string | null; photo_alt: string | null };
export type SeedCategory = { slug: string; name: string };
export type SeedTrainer = {
  slug: string;
  name: string;
  credentials: string | null;
  bio: string | null;
  photo_url: string | null;
  photo_alt: string | null;
};
export type SeedPost = {
  slug: string;
  title: string;
  excerpt: string | null;
  content_html: string;
  featured_image_url: string | null;
  featured_image_alt: string | null;
  status: 'draft' | 'published';
  published_at: string | null;
  read_time: string | null;
  created_at: string;
  author_slug: string;
  category_slugs: string[];
};
export type SeedCourse = {
  slug: string;
  title: string;
  title_ar: string | null;
  tagline: string | null;
  overview_html: string;
  hero_image_url: string | null;
  hero_image_alt: string | null;
  duration: string | null;
  eligibility: string | null;
  category: string | null;
  pill_label: string | null;
  badge: string | null;
  availability: string | null;
  sort_order: number;
  status: 'draft';
  trainer_slugs: string[];
};
export type SeedSetting = { key: SettingsKey; value: unknown };

export type SeedPlan = {
  authors: SeedAuthor[];
  categories: SeedCategory[];
  trainers: SeedTrainer[];
  posts: SeedPost[];
  courses: SeedCourse[];
  settings: SeedSetting[];
};

/** Trainer profiles as shown in src/components/FoundersSection.tsx (photos in /public/founders). */
const TRAINERS: (SeedTrainer & { aliases: string[] })[] = [
  {
    slug: 'dr-azaiba-salim-kara',
    name: 'Dr. Azaiba Salim Kara',
    aliases: ['Dr. Azaiba Kara', 'Dr. Azaiba Salim Kara'],
    credentials: 'Aesthetic Practitioner & Laser Specialist · NCLC Certified, USA',
    bio:
      'Azaiba leads our laser and aesthetic device training, combining clinical tissue physics with strict safety protocols in Abu Dhabi. ' +
      'Trained in Homeopathic Medicine with an NCLC qualification (USA), she directs workstation training with Alma, Fotona, and Candela protocols.',
    photo_url: '/founders/dr-azaiba-salim-kara.jpg',
    photo_alt: 'Portrait of Dr. Azaiba Salim Kara',
  },
  {
    slug: 'dr-seeta-yadav',
    name: 'Dr. Seeta Yadav',
    aliases: ['Dr. Seeta Yadav'],
    credentials: 'Educational Director & Clinical Aesthetician · CIBTAC Lead Educator',
    bio:
      'Seeta directs curriculum standards, CIBTAC qualification alignment, and workstation assessment criteria across our aesthetic programmes. ' +
      'Her medical teaching background ensures every student masters facial electrotherapy, facial anatomy, and patient consultation ethics.',
    photo_url: '/founders/dr-seeta-yadav.jpg',
    photo_alt: 'Portrait of Dr. Seeta Yadav',
  },
];

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Legacy dates are calendar days; publish them at midnight Abu Dhabi time. */
function dubaiMidnight(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Invalid legacy date: ${date}`);
  return `${date}T00:00:00+04:00`;
}

function readJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf-8')) as T;
}

const LEGACY_EXTRA_CATEGORIES = ['Beauty Education'];

export function buildSeedPlan(): SeedPlan {
  const blogs = readJson<LegacyBlog[]>('data/blogs.json');
  const content = readJson<ContentJson>('src/content.json');

  // Authors + categories from the legacy posts.
  const authors = new Map<string, SeedAuthor>();
  const categories = new Map<string, SeedCategory>();
  for (const b of blogs) {
    const a = authorInputSchema.parse({ name: b.author, slug: slugify(b.author) });
    authors.set(a.slug, { slug: a.slug, name: a.name, bio: a.bio, photo_url: a.photo_url, photo_alt: a.photo_alt });
    const c = categoryInputSchema.parse({ name: b.category, slug: slugify(b.category) });
    categories.set(c.slug, c);
  }
  // The pre-CMS /blog page also offered a "Beauty Education" filter tab with no posts yet; the
  // tabs now come from the categories table, so it is seeded to keep the page identical (B-13).
  for (const name of LEGACY_EXTRA_CATEGORIES) {
    const c = categoryInputSchema.parse({ name, slug: slugify(name) });
    if (!categories.has(c.slug)) categories.set(c.slug, c);
  }

  const posts: SeedPost[] = blogs.map((b) => {
    const publishedAt = dubaiMidnight(b.date);
    const parsed = postInputSchema.parse({
      title: b.title,
      slug: b.slug,
      excerpt: b.excerpt,
      content_html: sanitizeHtml(legacyMarkdownToHtml(b.content)),
      featured_image_url: b.coverImage || null,
      featured_image_alt: b.coverImage ? b.title : null,
      status: b.published ? 'published' : 'draft',
      published_at: publishedAt,
      read_time: b.readTime,
    });
    return {
      slug: parsed.slug,
      title: parsed.title,
      excerpt: parsed.excerpt,
      content_html: parsed.content_html,
      featured_image_url: parsed.featured_image_url,
      featured_image_alt: parsed.featured_image_alt,
      status: parsed.status,
      published_at: parsed.published_at,
      read_time: parsed.read_time,
      created_at: publishedAt,
      author_slug: slugify(b.author),
      category_slugs: [slugify(b.category)],
    };
  });

  const trainers: SeedTrainer[] = TRAINERS.map(({ aliases: _aliases, ...t }) => {
    const parsed = trainerInputSchema.parse(t);
    return { ...parsed, slug: t.slug };
  });
  const trainerByAlias = new Map<string, string>();
  for (const t of TRAINERS) for (const alias of t.aliases) trainerByAlias.set(alias, t.slug);

  const courses: SeedCourse[] = COURSE_CATALOGUE.map((c, index) => {
    const parsed = courseInputSchema.parse({
      title: c.title,
      slug: c.id,
      title_ar: c.arabicTitle,
      tagline: c.description,
      overview_html: sanitizeHtml(`<p>${escapeHtml(c.description)}</p>`),
      hero_image_url: c.image,
      hero_image_alt: `${c.title} training at Al Novelle`,
      duration: c.duration,
      eligibility: c.audience,
      category: c.category,
      pill_label: c.pillLabel,
      badge: c.badge,
      availability: c.status,
      sort_order: (index + 1) * 10,
      status: 'draft',
    });
    const trainerSlug = c.trainer ? trainerByAlias.get(c.trainer) : undefined;
    if (c.trainer && !trainerSlug) throw new Error(`Unknown trainer "${c.trainer}" on course ${c.id}`);
    return {
      slug: parsed.slug,
      title: parsed.title,
      title_ar: parsed.title_ar,
      tagline: parsed.tagline,
      overview_html: parsed.overview_html,
      hero_image_url: parsed.hero_image_url,
      hero_image_alt: parsed.hero_image_alt,
      duration: parsed.duration,
      eligibility: parsed.eligibility,
      category: parsed.category,
      pill_label: parsed.pill_label,
      badge: parsed.badge,
      availability: parsed.availability,
      sort_order: parsed.sort_order,
      status: 'draft',
      trainer_slugs: trainerSlug ? [trainerSlug] : [],
    };
  });

  const setting = <K extends SettingsKey>(key: K, value: unknown): SeedSetting => ({ key, value: parseSetting(key, value) });
  const settings: SeedSetting[] = [
    setting('brand.name', content.brandName),
    setting('contact.phone', content.phone),
    setting('contact.whatsapp', content.phone.replace(/\D/g, '')),
    setting('contact.email', content.email),
    setting('contact.address', content.address),
    // The current footer links only to the networks' home pages; real profiles are an open client input.
    setting('social.links', { instagram: null, facebook: null, linkedin: null, youtube: null, tiktok: null }),
    setting('business.info', {
      legalName: content.legalName ?? content.brandName,
      tradeLicence: content.tradeLicence ?? null,
      streetAddress: 'Unit 1001, LAVG Building, Al Zahiyah (16)',
      addressLocality: 'Abu Dhabi',
      addressRegion: 'Abu Dhabi',
      addressCountry: 'AE',
      openingHours: [],
      addressConfirmed: false,
    }),
    setting('seo.default_title', 'Al Novelle | Aesthetic Training Academy in Abu Dhabi'),
    setting(
      'seo.default_description',
      'Al Novelle is an aesthetic training academy in Abu Dhabi offering structured education in beauty therapy, clinical aesthetics, and laser technologies.',
    ),
  ];

  return {
    authors: [...authors.values()],
    categories: [...categories.values()],
    trainers,
    posts,
    courses,
    settings,
  };
}
