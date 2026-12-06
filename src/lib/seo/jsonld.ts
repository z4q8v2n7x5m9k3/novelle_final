import type {
  BlogPosting,
  BreadcrumbList,
  Course,
  CourseInstance,
  EducationalOrganization,
  FAQPage,
  Graph,
  OpeningHoursSpecification,
  PostalAddress,
  WebSite,
  WithContext,
} from 'schema-dts';
import type { SettingsValues } from '@/lib/validation/settings';
import { groupHours, dayLabel } from '@/lib/settings/format';
import { siteUrl } from './post';
import { parseFee } from './course';

/**
 * Structured data (S-06..S-11). One connected graph: the sitewide Organization and WebSite nodes
 * (root layout) carry stable @ids, and every page-level node (BlogPosting, Course) points to the
 * organisation by @id instead of repeating it. Builders are pure and typed with schema-dts; unit
 * tests check the required properties. No Review / AggregateRating markup anywhere (S-11).
 */

export const orgId = (base: string = siteUrl()) => `${base}/#organization`;
export const websiteId = (base: string = siteUrl()) => `${base}/#website`;

const abs = (url: string, base: string) => new URL(url, `${base}/`).toString();

type SiteGraphSettings = Pick<
  SettingsValues,
  'brand.name' | 'contact.phone' | 'contact.email' | 'contact.hours' | 'social.links' | 'business.info'
>;

/** Opening hours for schema.org: one spec per run of days with the same hours; closed days omitted. */
export function openingHoursSpecification(hours: SettingsValues['contact.hours']): OpeningHoursSpecification[] {
  return groupHours(hours)
    .filter((g) => !g.closed && g.opens && g.closes)
    .map((g) => {
      const days = hours.slice(hours.findIndex((d) => d.day === g.from), hours.findIndex((d) => d.day === g.to) + 1);
      return {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: days.map((d) => dayLabel(d.day)) as OpeningHoursSpecification['dayOfWeek'] & string[],
        opens: g.opens!,
        closes: g.closes!,
      };
    });
}

/**
 * Sitewide graph (S-09): EducationalOrganization + WebSite, linked by @id. The address, geo
 * coordinates, opening hours and the LocalBusiness type are added only once the client has
 * confirmed the address (business.info.addressConfirmed); until then nothing is guessed.
 * No SearchAction: the site has no search.
 */
export function siteGraph(s: SiteGraphSettings, base: string = siteUrl()): Graph {
  const info = s['business.info'];
  const sameAs = Object.values(s['social.links']).filter((u): u is string => Boolean(u));
  const logo = abs(info.logoUrl, base);

  const org: Exclude<EducationalOrganization, string> = {
    '@type': 'EducationalOrganization',
    '@id': orgId(base),
    name: s['brand.name'],
    legalName: info.legalName,
    url: `${base}/`,
    logo: { '@type': 'ImageObject', url: logo },
    image: logo,
    email: s['contact.email'],
    telephone: s['contact.phone'],
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'admissions',
      telephone: s['contact.phone'],
      email: s['contact.email'],
      areaServed: 'AE',
    },
  };
  if (sameAs.length) org.sameAs = sameAs;
  if (info.tradeLicence) org.identifier = info.tradeLicence;

  // Properties schema-dts cannot type on this node (array @type, LocalBusiness-only fields).
  const extra: Record<string, unknown> = {};
  if (info.addressConfirmed && info.streetAddress && info.addressLocality) {
    const address: PostalAddress = {
      '@type': 'PostalAddress',
      streetAddress: info.streetAddress,
      addressLocality: info.addressLocality,
      addressCountry: info.addressCountry,
    };
    if (info.addressRegion) address.addressRegion = info.addressRegion;
    if (info.postalCode) address.postalCode = info.postalCode;
    // Both types: LocalBusiness is valid only with a real address (Rich Results requirement).
    extra['@type'] = ['EducationalOrganization', 'LocalBusiness'];
    org.address = address;
    const spec = openingHoursSpecification(s['contact.hours']);
    if (spec.length) extra.openingHoursSpecification = spec;
    if (info.latitude !== null && info.longitude !== null) {
      org.location = { '@type': 'Place', geo: { '@type': 'GeoCoordinates', latitude: info.latitude, longitude: info.longitude } };
      extra.geo = { '@type': 'GeoCoordinates', latitude: info.latitude, longitude: info.longitude };
    }
  }

  const website: Exclude<WebSite, string> = {
    '@type': 'WebSite',
    '@id': websiteId(base),
    url: `${base}/`,
    name: s['brand.name'],
    inLanguage: 'en-AE',
    publisher: { '@id': orgId(base) },
  };

  const orgNode = { ...org, ...extra } as unknown as EducationalOrganization;
  return { '@context': 'https://schema.org', '@graph': [orgNode, website] };
}

export type Crumb = { name: string; path: string };

/** Home → section → item (S-08). Paths are site-relative; the last crumb is the page itself. */
export function breadcrumbJsonLd(crumbs: Crumb[], base: string = siteUrl()): WithContext<BreadcrumbList> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: c.path === '/' ? `${base}/` : `${base}${c.path}`,
    })),
  };
}

export type BlogPostingInput = {
  title: string;
  description: string;
  url: string;
  canonical: string;
  image: string;
  imageAlt?: string | null;
  datePublished: string | null;
  dateModified: string;
  author: { name: string; url?: string | null } | null;
  categories?: string[];
  tags?: string[];
};

/** BlogPosting (S-06): publisher is the organisation node; author a Person when the post has one. */
export function blogPostingJsonLd(p: BlogPostingInput, base: string = siteUrl()): WithContext<BlogPosting> {
  const data: WithContext<BlogPosting> = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${p.url}#article`,
    headline: p.title,
    description: p.description,
    url: p.url,
    image: [abs(p.image, base)],
    dateModified: p.dateModified,
    author: p.author ? { '@type': 'Person', name: p.author.name, ...(p.author.url ? { url: p.author.url } : {}) } : { '@id': orgId(base) },
    publisher: { '@id': orgId(base) },
    mainEntityOfPage: { '@type': 'WebPage', '@id': p.canonical },
    isPartOf: { '@id': websiteId(base) },
    inLanguage: 'en-AE',
  };
  if (p.datePublished) data.datePublished = p.datePublished;
  if (p.categories?.length) data.articleSection = p.categories;
  if (p.tags?.length) data.keywords = p.tags.join(', ');
  return data;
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

/** Course (S-07): provider is the organisation node; a CourseInstance per upcoming batch; offers only for a clear AED fee. */
export function courseJsonLd(c: CourseJsonLdInput, base: string = siteUrl()): WithContext<Course> {
  const url = `${base}/courses/${c.slug}`;
  const offer = parseFee(c.fees);
  const data: WithContext<Course> = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    '@id': `${url}#course`,
    name: c.title,
    description: c.description,
    url,
    provider: { '@id': orgId(base) },
    inLanguage: 'en',
  };
  if (c.image) data.image = abs(c.image, base);
  if (c.batches.length > 0) {
    data.hasCourseInstance = c.batches.map((b) => {
      const instance: CourseInstance = {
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
    data.offers = { '@type': 'Offer', price: offer.price, priceCurrency: offer.currency, category: 'Paid', url };
  }
  return data;
}

/** FAQPage only when the page shows FAQs (S-10); questions match the visible ones. */
export function faqPageJsonLd(faqs: { question: string; answer: string }[]): WithContext<FAQPage> | null {
  if (faqs.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
  };
}

/** All JSON-LD blocks for a course page, in output order. */
export function coursePageJsonLd(c: CourseJsonLdInput, base: string = siteUrl()): object[] {
  const blocks: object[] = [
    courseJsonLd(c, base),
    breadcrumbJsonLd(
      [
        { name: 'Home', path: '/' },
        { name: 'Courses', path: '/courses' },
        { name: c.title, path: `/courses/${c.slug}` },
      ],
      base,
    ),
  ];
  const faq = faqPageJsonLd(c.faqs.map((f) => ({ question: f.question, answer: f.answer_text })));
  if (faq) blocks.push(faq);
  return blocks;
}

/** JSON-LD must never close its own <script>: escape "<". */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
