import type { Metadata } from 'next';
import { PAGE_SEO_DEFAULTS } from '@/lib/settings/defaults';
import { SEO_PAGES, type OgImage, type SeoPageKey, type SettingsValues } from '@/lib/validation/settings';
import { siteUrl } from './post';

/**
 * Page metadata (S-03). Every public route gets a unique title with the brand exactly once, a
 * description, an absolute canonical (no query string; no trailing slash except the root), robots,
 * Open Graph (1200×630 image with alt, site_name, locale en_AE) and a summary_large_image card.
 */

export const OG_LOCALE = 'en_AE';
export const OG_SIZE = { width: 1200, height: 630 } as const;

/**
 * Absolute canonical for a site path, never with a trailing slash or query: "/" → "https://novelle.ae"
 * (Next.js emits the root URL without a slash, so every canonical follows the same rule),
 * "/about/" → "https://novelle.ae/about".
 */
export function canonicalFor(path: string, base: string = siteUrl()): string {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '');
  return clean ? `${base}${clean.startsWith('/') ? clean : `/${clean}`}` : base;
}

/**
 * The full title with the brand exactly once: a title that already names the brand is used as is,
 * anything else goes through the template ("%s | Al Novelle").
 */
export function brandedTitle(title: string, template: string, brand: string): string {
  const t = title.trim();
  if (!t) return brand;
  return t.toLowerCase().includes(brand.toLowerCase()) ? t : template.replace('%s', t);
}

type SeoSettings = Pick<SettingsValues, 'brand.name' | 'seo.title_template' | 'seo.default_og_image'>;

export type MetaInput = {
  /** Title before branding (or an already-branded title). */
  title: string;
  description: string;
  path: string;
  /** Overrides the canonical (an article's own canonical_url). */
  canonical?: string;
  image?: OgImage | null;
  index?: boolean;
  follow?: boolean;
  type?: 'website' | 'article';
  article?: { publishedTime?: string | null; modifiedTime?: string; authors?: string[]; tags?: string[]; section?: string };
};

function ogImages(image: OgImage, base: string, isDefault: boolean) {
  const url = new URL(image.url, `${base}/`).toString();
  return [{ url, alt: image.alt, ...(isDefault ? OG_SIZE : {}) }];
}

/** Metadata for one public page. */
export function buildMetadata(s: SeoSettings, input: MetaInput, base: string = siteUrl()): Metadata {
  const brand = s['brand.name'];
  const title = brandedTitle(input.title, s['seo.title_template'], brand);
  const canonical = input.canonical || canonicalFor(input.path, base);
  const pageUrl = canonicalFor(input.path, base);
  const image = input.image ?? s['seo.default_og_image'];
  const images = ogImages(image, base, !input.image || input.image.url === s['seo.default_og_image'].url);
  const index = input.index !== false;
  const follow = input.follow !== false;
  return {
    title: { absolute: title },
    description: input.description,
    alternates: { canonical },
    robots: { index, follow, googleBot: { index, follow } },
    openGraph: {
      type: input.type ?? 'website',
      title,
      description: input.description,
      url: pageUrl,
      siteName: brand,
      locale: OG_LOCALE,
      images,
      ...(input.type === 'article' && input.article
        ? {
            publishedTime: input.article.publishedTime ?? undefined,
            modifiedTime: input.article.modifiedTime,
            authors: input.article.authors,
            tags: input.article.tags,
            section: input.article.section,
          }
        : {}),
    },
    twitter: { card: 'summary_large_image', title, description: input.description, images: images.map((i) => ({ url: i.url, alt: i.alt })) },
  };
}

/** Metadata for a static page editable on /admin/seo; blank fields use the code defaults. */
export function staticPageMetadata(page: SeoPageKey, s: SettingsValues, base: string = siteUrl()): Metadata {
  const own = s[`seo.page.${page}` as const];
  const defaults = PAGE_SEO_DEFAULTS[page];
  return buildMetadata(
    s,
    {
      title: own.title || defaults.title,
      description: own.description || defaults.description,
      path: SEO_PAGES[page].path,
      image: own.ogImage,
      index: own.index,
    },
    base,
  );
}
