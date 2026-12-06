/**
 * Pure seed plan built from the content that exists in the repo today.
 * No I/O except reading the source files; validated with the same zod schemas the admin uses.
 */
import fs from 'node:fs';
import path from 'node:path';
import { COURSE_CATALOGUE } from '../seed-data/courses';
import { sanitizeHtml } from '../../src/lib/sanitize';
import {
  authorInputSchema,
  categoryInputSchema,
  courseInputSchema,
  parseSetting,
  SETTINGS_KEYS,
  postInputSchema,
  slugify,
  trainerInputSchema,
  type SettingsKey,
} from '../../src/lib/validation';
import { legacyMarkdownToHtml } from './legacy-markdown';
import { DEFAULT_SETTINGS } from '../../src/lib/settings/defaults';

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
  /** Legacy /api/settings homepage block (P5 inventory, DECISIONS #82). */
  homepage?: {
    hero?: { title?: string; subtitle?: string; description?: string; backgroundImage?: string };
    bigStatement?: { image1?: string; image2?: string };
  };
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

/** "Build Your Future in Aesthetic Education" → ["Build Your Future", "in Aesthetic Education"] (the hero's two lines). */
export function splitHeroTitle(title: string | undefined): [string | undefined, string | undefined] {
  if (!title) return [undefined, undefined];
  const i = title.indexOf(' in ');
  return i > 0 ? [title.slice(0, i).trim(), title.slice(i + 1).trim()] : [title.trim(), ''];
}

export function buildSeedPlan(): SeedPlan {
  const blogs = readJson<LegacyBlog[]>('data/blogs.json');
  const content = readJson<ContentJson>('scripts/seed-data/content.json');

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
  // Legacy keys come from the old content.json; keys added in P5 start from the site's current
  // values (DEFAULT_SETTINGS). Seeding never overwrites an existing key unless --overwrite.
  const hero = content.homepage?.hero;
  const [titleLine1, titleLine2] = splitHeroTitle(hero?.title);
  const legacy: Partial<Record<SettingsKey, unknown>> = {
    'brand.name': content.brandName,
    'contact.phone': content.phone,
    'contact.whatsapp': content.phone.replace(/\D/g, ''),
    'contact.email': content.email,
    'contact.address': content.address,
    'business.info': {
      ...DEFAULT_SETTINGS['business.info'],
      legalName: content.legalName ?? content.brandName,
      tradeLicence: content.tradeLicence ?? null,
    },
    'homepage.content': {
      hero: {
        tagline: hero?.subtitle ?? DEFAULT_SETTINGS['homepage.content'].hero.tagline,
        titleLine1: titleLine1 ?? DEFAULT_SETTINGS['homepage.content'].hero.titleLine1,
        titleLine2: titleLine2 ?? DEFAULT_SETTINGS['homepage.content'].hero.titleLine2,
        description: hero?.description ?? DEFAULT_SETTINGS['homepage.content'].hero.description,
        backgroundImage: hero?.backgroundImage ?? DEFAULT_SETTINGS['homepage.content'].hero.backgroundImage,
      },
      // Only image2 was ever rendered (BigStatement); image1 and academyApproach were unused.
      bigStatement: { image: content.homepage?.bigStatement?.image2 ?? DEFAULT_SETTINGS['homepage.content'].bigStatement.image },
    },
  };
  const settings: SeedSetting[] = SETTINGS_KEYS.map((key) => setting(key, key in legacy ? legacy[key] : DEFAULT_SETTINGS[key]));

  return {
    authors: [...authors.values()],
    categories: [...categories.values()],
    trainers,
    posts,
    courses,
    settings,
  };
}
