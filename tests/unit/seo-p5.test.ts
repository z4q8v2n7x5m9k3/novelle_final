import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, PAGE_SEO_DEFAULTS } from '@/lib/settings/defaults';
import { blogPostingJsonLd, breadcrumbJsonLd, coursePageJsonLd, faqPageJsonLd, openingHoursSpecification, serializeJsonLd, siteGraph } from '@/lib/seo/jsonld';
import { brandedTitle, buildMetadata, canonicalFor, staticPageMetadata } from '@/lib/seo/metadata';
import { DISALLOWED_PATHS, isIndexableDeployment } from '@/lib/seo/indexing';
import type { SettingsValues } from '@/lib/validation/settings';

const BASE = 'https://novelle.ae';
const S = DEFAULT_SETTINGS;
type Node = Record<string, unknown>;

describe('canonicalFor / brandedTitle (S-03)', () => {
  it('absolute, no query or hash, never a trailing slash', () => {
    expect(canonicalFor('/', BASE)).toBe('https://novelle.ae');
    expect(canonicalFor('/about/', BASE)).toBe('https://novelle.ae/about');
    expect(canonicalFor('/courses?course=x#f', BASE)).toBe('https://novelle.ae/courses');
    expect(canonicalFor('blog', BASE)).toBe('https://novelle.ae/blog');
  });
  it('brand exactly once', () => {
    expect(brandedTitle('Gallery', '%s | Al Novelle', 'Al Novelle')).toBe('Gallery | Al Novelle');
    expect(brandedTitle('Contact Al Novelle | Abu Dhabi', '%s | Al Novelle', 'Al Novelle')).toBe('Contact Al Novelle | Abu Dhabi');
    expect(brandedTitle('about al novelle', '%s | Al Novelle', 'Al Novelle')).toBe('about al novelle');
    expect(brandedTitle('', '%s | Al Novelle', 'Al Novelle')).toBe('Al Novelle');
  });
});

describe('buildMetadata / staticPageMetadata (S-01..S-03)', () => {
  it('empty page SEO falls back to the page defaults and the default OG image', () => {
    const m = staticPageMetadata('gallery', S, BASE);
    expect(m.title).toEqual({ absolute: PAGE_SEO_DEFAULTS.gallery.title });
    expect(m.description).toBe(PAGE_SEO_DEFAULTS.gallery.description);
    expect(m.alternates?.canonical).toBe('https://novelle.ae/gallery');
    const og = m.openGraph as Node & { images: Node[] };
    expect(og.locale).toBe('en_AE');
    expect(og.siteName).toBe('Al Novelle');
    expect(og.url).toBe('https://novelle.ae/gallery');
    expect(og.images[0]).toMatchObject({ url: 'https://novelle.ae/og/default.png', width: 1200, height: 630, alt: S['seo.default_og_image'].alt });
    expect((m.twitter as Node).card).toBe('summary_large_image');
    expect(m.robots).toMatchObject({ index: true, follow: true });
  });
  it('page values override; noindex is honoured; title template applied once', () => {
    const s: SettingsValues = {
      ...S,
      'seo.page.about': { title: 'Our story', description: 'D'.repeat(130), ogImage: { url: '/x.png', alt: 'X' }, index: false },
    };
    const m = staticPageMetadata('about', s, BASE);
    expect(m.title).toEqual({ absolute: 'Our story | Al Novelle' });
    expect(m.description).toBe('D'.repeat(130));
    expect((m.openGraph as Node & { images: Node[] }).images[0]).toMatchObject({ url: 'https://novelle.ae/x.png', alt: 'X' });
    expect(m.robots).toMatchObject({ index: false });
  });
  it('a custom template is used', () => {
    const m = buildMetadata({ ...S, 'seo.title_template': 'Al Novelle — %s' }, { title: 'Blog', description: 'd', path: '/blog' }, BASE);
    expect(m.title).toEqual({ absolute: 'Al Novelle — Blog' });
  });
});

describe('siteGraph (S-09)', () => {
  it('Organization + WebSite linked by @id; no address, hours or LocalBusiness until confirmed; no SearchAction', () => {
    const g = siteGraph(S, BASE) as unknown as { '@graph': Node[] };
    const [org, site] = g['@graph'];
    expect(org['@type']).toBe('EducationalOrganization');
    expect(org['@id']).toBe('https://novelle.ae/#organization');
    expect(org.name).toBe('Al Novelle');
    expect(org.telephone).toBe(S['contact.phone']);
    expect(org.contactPoint).toMatchObject({ '@type': 'ContactPoint', telephone: S['contact.phone'], email: S['contact.email'] });
    expect(org.address).toBeUndefined();
    expect(org.openingHoursSpecification).toBeUndefined();
    expect(org.sameAs).toBeUndefined();
    expect(site).toMatchObject({ '@type': 'WebSite', '@id': 'https://novelle.ae/#website', publisher: { '@id': 'https://novelle.ae/#organization' } });
    expect(JSON.stringify(g)).not.toMatch(/SearchAction|AggregateRating|Review/);
  });
  it('confirmed address adds LocalBusiness, address, hours and geo; sameAs lists social links', () => {
    const s: SettingsValues = {
      ...S,
      'social.links': { ...S['social.links'], instagram: 'https://instagram.com/alnovelle' },
      'business.info': { ...S['business.info'], addressConfirmed: true, latitude: 24.49, longitude: 54.37 },
    };
    const [org] = (siteGraph(s, BASE) as unknown as { '@graph': Node[] })['@graph'];
    expect(org['@type']).toEqual(['EducationalOrganization', 'LocalBusiness']);
    expect(org.address).toMatchObject({ streetAddress: 'Unit 1001, LAVG Building, Al Zahiyah (16)', addressLocality: 'Abu Dhabi', addressCountry: 'AE' });
    expect(org.openingHoursSpecification).toEqual([
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '09:00', closes: '18:00' },
    ]);
    expect(org.geo).toMatchObject({ latitude: 24.49, longitude: 54.37 });
    expect(org.sameAs).toEqual(['https://instagram.com/alnovelle']);
  });
  it('openingHoursSpecification splits runs with different hours and omits closed days', () => {
    const hours = S['contact.hours'].map((d) => (d.day === 'saturday' ? { ...d, opens: '10:00', closes: '14:00' } : d));
    const spec = openingHoursSpecification(hours);
    expect(spec).toHaveLength(2);
    expect(spec[1]).toMatchObject({ dayOfWeek: ['Saturday'], opens: '10:00', closes: '14:00' });
  });
});

describe('page JSON-LD builders (S-06, S-07, S-08, S-10)', () => {
  it('BlogPosting: publisher @id, Person author, dates, image, mainEntityOfPage', () => {
    const p = blogPostingJsonLd(
      {
        title: 'T',
        description: 'D',
        url: `${BASE}/blog/t`,
        canonical: `${BASE}/blog/t`,
        image: '/img.png',
        datePublished: '2026-01-01T00:00:00Z',
        dateModified: '2026-01-02T00:00:00Z',
        author: { name: 'Dr A' },
      },
      BASE,
    ) as unknown as Node;
    expect(p).toMatchObject({
      '@type': 'BlogPosting',
      publisher: { '@id': `${BASE}/#organization` },
      author: { '@type': 'Person', name: 'Dr A' },
      datePublished: '2026-01-01T00:00:00Z',
      dateModified: '2026-01-02T00:00:00Z',
      image: [`${BASE}/img.png`],
      mainEntityOfPage: { '@type': 'WebPage', '@id': `${BASE}/blog/t` },
    });
  });
  it('BlogPosting without an author credits the organisation', () => {
    const p = blogPostingJsonLd({ title: 'T', description: 'D', url: 'u', canonical: 'u', image: '/i.png', datePublished: null, dateModified: 'x', author: null }, BASE) as unknown as Node;
    expect(p.author).toEqual({ '@id': `${BASE}/#organization` });
    expect(p.datePublished).toBeUndefined();
  });
  it('BreadcrumbList positions and absolute items', () => {
    const b = breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }], BASE) as unknown as { itemListElement: Node[] };
    expect(b.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE}/` },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${BASE}/blog` },
    ]);
  });
  it('course page: Course with provider @id + breadcrumbs; FAQPage only with FAQs', () => {
    const course = { title: 'C', slug: 'c', description: 'd', image: null, fees: null, duration: null, batches: [], faqs: [] };
    const blocks = coursePageJsonLd(course, BASE) as Node[];
    expect(blocks.map((b) => b['@type'])).toEqual(['Course', 'BreadcrumbList']);
    expect(blocks[0].provider).toEqual({ '@id': `${BASE}/#organization` });
    const withFaq = coursePageJsonLd({ ...course, faqs: [{ question: 'Q?', answer_text: 'A.' }] }, BASE) as Node[];
    expect(withFaq.map((b) => b['@type'])).toEqual(['Course', 'BreadcrumbList', 'FAQPage']);
    expect(faqPageJsonLd([])).toBeNull();
  });
  it('serializeJsonLd escapes < so a value cannot close the script tag', () => {
    expect(serializeJsonLd({ a: '</script><script>x' })).not.toContain('</script>');
    expect(JSON.parse(serializeJsonLd({ a: '</script>' }))).toEqual({ a: '</script>' });
  });
});

describe('indexing (S-05)', () => {
  it('only the Vercel production deployment is indexable', () => {
    expect(isIndexableDeployment({ VERCEL_ENV: 'production' })).toBe(true);
    expect(isIndexableDeployment({ VERCEL_ENV: 'preview' })).toBe(false);
    expect(isIndexableDeployment({ VERCEL_ENV: 'development' })).toBe(false);
    expect(isIndexableDeployment({})).toBe(false);
    expect(DISALLOWED_PATHS).toEqual(['/admin', '/api/']);
  });
});
