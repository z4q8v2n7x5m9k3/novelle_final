import { describe, expect, it } from 'vitest';
import { courseInputSchema, courseBatchSchema } from '@/lib/validation/course';
import { dubaiToday, formatBatchDate, formatBatchRange, isPastBatch, nextBatch, sortBatches, upcomingBatches } from '@/lib/courses/batches';
import { categoriesInOrder, relatedCourses } from '@/lib/courses/related';
import { enquiryHref, parseCourseParam, preselectedCourse } from '@/lib/courses/preselect';
import { courseCanonicalUrl, courseSeoDescription, courseSeoTitle, parseFee } from '@/lib/seo/course';
import { breadcrumbJsonLd, courseJsonLd, coursePageJsonLd, faqPageJsonLd, serializeJsonLd } from '@/lib/seo/jsonld';
import { courseCtaLabel } from '@/components/course/CourseCard';

/** Course template logic (C-01..C-13, S-07, S-10). Pure functions; no database. */

const base = { title: 'Dermaplaning', slug: 'dermaplaning' };

describe('course schema (C-02..C-07)', () => {
  it('fills defaults and keeps child order', () => {
    const c = courseInputSchema.parse({
      ...base,
      modules: [{ title: 'One' }, { title: 'Two', description_html: '<p>x</p>' }],
      faqs: [{ question: 'Q?', answer_html: '<p>A</p>' }],
    });
    expect(c.status).toBe('draft');
    expect(c.modules.map((m) => m.title)).toEqual(['One', 'Two']);
    expect(c.modules[0].description_html).toBe('');
    expect(c.trainer_ids).toEqual([]);
    expect(c.robots_index).toBe(true);
  });

  it('requires a title, a valid slug and alt text for the hero image', () => {
    const r = courseInputSchema.safeParse({ title: '', slug: 'Bad Slug', hero_image_url: '/h.webp' });
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['title', 'slug', 'hero_image_alt']));
  });

  it('rejects an empty FAQ answer and an untitled module', () => {
    const r = courseInputSchema.safeParse({ ...base, modules: [{ title: '' }], faqs: [{ question: 'Q?', answer_html: '' }] });
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['modules.0.title', 'faqs.0.answer_html']));
  });

  it('batch: start required, blank end becomes null, end before start is refused', () => {
    expect(courseBatchSchema.safeParse({ label: 'A', start_date: '' }).error?.issues[0].message).toBe('Start date is required');
    expect(courseBatchSchema.safeParse({ label: 'A', start_date: '2027-13-40' }).error?.issues[0].message).toBe('Start date must be a valid date');
    expect(courseBatchSchema.parse({ label: 'A', start_date: '2027-01-02', end_date: '' }).end_date).toBeNull();
    const bad = courseBatchSchema.safeParse({ label: 'A', start_date: '2027-02-10', end_date: '2027-02-09' });
    expect(bad.error?.issues[0].path).toEqual(['end_date']);
    expect(courseBatchSchema.safeParse({ label: 'A', start_date: '2027-02-10', end_date: '2027-02-10' }).success).toBe(true);
  });

  it('caps child list sizes', () => {
    const tooMany = Array.from({ length: 11 }, () => '0b6d3c1e-7f0a-4c2b-9d7e-1a2b3c4d5e6f');
    expect(courseInputSchema.safeParse({ ...base, trainer_ids: tooMany }).success).toBe(false);
  });
});

describe('batch filtering in Asia/Dubai (C-04)', () => {
  // 2027-03-01 21:30 UTC is already 2 March in Dubai (UTC+4).
  const lateUtc = Date.parse('2027-03-01T21:30:00Z');

  it('uses the Dubai calendar day', () => {
    expect(dubaiToday(lateUtc)).toBe('2027-03-02');
    expect(dubaiToday(Date.parse('2027-03-01T19:59:00Z'))).toBe('2027-03-01');
  });

  it('a batch is past only after its last day', () => {
    const today = '2027-03-02';
    expect(isPastBatch({ start_date: '2027-03-01', end_date: null }, today)).toBe(true);
    expect(isPastBatch({ start_date: '2027-03-02', end_date: null }, today)).toBe(false);
    expect(isPastBatch({ start_date: '2027-02-01', end_date: '2027-03-02' }, today)).toBe(false); // running, ends today
    expect(isPastBatch({ start_date: '2027-02-01', end_date: '2027-03-01' }, today)).toBe(true);
  });

  it('upcoming: hides past ones, earliest first; next prefers one not yet started', () => {
    const batches = [
      { label: 'later', start_date: '2027-06-01', end_date: null, position: 0 },
      { label: 'past', start_date: '2027-01-01', end_date: '2027-01-31', position: 1 },
      { label: 'running', start_date: '2027-02-15', end_date: '2027-04-15', position: 2 },
      { label: 'soon', start_date: '2027-04-01', end_date: null, position: 3 },
    ];
    const today = '2027-03-02';
    expect(upcomingBatches(batches, today).map((b) => b.label)).toEqual(['running', 'soon', 'later']);
    expect(nextBatch(batches, today)?.label).toBe('soon');
    expect(nextBatch(batches.filter((b) => b.label === 'running' || b.label === 'past'), today)?.label).toBe('running');
    expect(nextBatch([], today)).toBeNull();
  });

  it('same-day batches keep their saved order', () => {
    const s = sortBatches([
      { start_date: '2027-05-01', end_date: null, position: 2 },
      { start_date: '2027-05-01', end_date: null, position: 1 },
    ]);
    expect(s.map((b) => b.position)).toEqual([1, 2]);
  });

  it('formats calendar days without shifting them', () => {
    expect(formatBatchDate('2027-03-01')).toBe('1 March 2027');
    expect(formatBatchDate('2027-03-01', 'short')).toBe('1 Mar 2027');
    expect(formatBatchRange({ start_date: '2027-03-01', end_date: '2027-04-30' })).toBe('1 March 2027 – 30 April 2027');
    expect(formatBatchRange({ start_date: '2027-03-01', end_date: '2027-03-01' })).toBe('1 March 2027');
  });
});

describe('related courses and listing tabs (C-01, C-12)', () => {
  const all = [
    { slug: 'a', category: 'Facial', sort_order: 10 },
    { slug: 'b', category: 'Body', sort_order: 20 },
    { slug: 'c', category: 'Facial', sort_order: 30 },
    { slug: 'd', category: 'Beauty', sort_order: 40 },
    { slug: 'e', category: 'Facial', sort_order: 5 },
  ];

  it('same category first (listing order), then the rest, max 3, never itself', () => {
    expect(relatedCourses(all[0], all).map((c) => c.slug)).toEqual(['e', 'c', 'b']);
    expect(relatedCourses(all[1], all).map((c) => c.slug)).toEqual(['e', 'a', 'c']);
    expect(relatedCourses({ slug: 'x', category: null, sort_order: 0 }, all, 2).map((c) => c.slug)).toEqual(['e', 'a']);
    expect(relatedCourses(all[0], [all[0]])).toEqual([]);
  });

  it('tabs follow first appearance in listing order', () => {
    expect(categoriesInOrder([...all].sort((x, y) => x.sort_order - y.sort_order))).toEqual(['Facial', 'Body', 'Beauty']);
    expect(categoriesInOrder([{ category: null }, { category: 'X' }])).toEqual(['X']);
  });

  it('card CTA follows availability (replaces the SPMU special case)', () => {
    expect(courseCtaLabel('Coming Soon (Register Interest)')).toBe('Register Your Interest');
    expect(courseCtaLabel('Enquiry / Pending Confirmation')).toBe('Enquire for Schedule');
    expect(courseCtaLabel('Open for Enquiry')).toBe('Enquire for Intake & Details');
    expect(courseCtaLabel(null)).toBe('Enquire for Intake & Details');
  });
});

describe('?course= pre-selection (C-08)', () => {
  const options = [
    { slug: 'dermaplaning', title: 'Dermaplaning' },
    { slug: 'nail-technology', title: 'Nail Technology' },
  ];

  it('parses only a well-formed slug', () => {
    expect(parseCourseParam('?course=dermaplaning')).toBe('dermaplaning');
    expect(parseCourseParam('course=Dermaplaning ')).toBe('dermaplaning');
    expect(parseCourseParam(new URLSearchParams('course=nail-technology&x=1'))).toBe('nail-technology');
    expect(parseCourseParam('?course=<script>')).toBeNull();
    expect(parseCourseParam('?course=a%20b')).toBeNull();
    expect(parseCourseParam('?course=')).toBeNull();
    expect(parseCourseParam(`?course=${'a'.repeat(121)}`)).toBeNull();
    expect(parseCourseParam(null)).toBeNull();
  });

  it('selects only a listed (published) course', () => {
    expect(preselectedCourse('?course=dermaplaning', options)?.title).toBe('Dermaplaning');
    expect(preselectedCourse('?course=advanced-facial-techniques', options)).toBeNull();
    expect(preselectedCourse('', options)).toBeNull();
  });

  it('builds the enquiry link', () => {
    expect(enquiryHref('dermaplaning')).toBe('/contact?course=dermaplaning#enquiry-form');
  });
});

describe('course SEO and JSON-LD (C-13, S-07, S-10)', () => {
  const B = 'https://novelle.ae';

  it('title, description and canonical fall back sensibly', () => {
    expect(courseSeoTitle({ ...base, seo_title: '  ' })).toBe('Dermaplaning');
    expect(courseSeoTitle({ ...base, seo_title: 'Custom' })).toBe('Custom');
    expect(courseSeoDescription({ ...base, tagline: 'Short tagline' })).toBe('Short tagline');
    expect(courseSeoDescription({ ...base, overview_text: 'From the overview' })).toBe('From the overview');
    expect(courseSeoDescription({ ...base, seo_description: 'Own', tagline: 'T' })).toBe('Own');
    expect(courseCanonicalUrl(base, B)).toBe('https://novelle.ae/courses/dermaplaning');
    expect(courseCanonicalUrl({ ...base, canonical_url: 'https://example.com/x' }, B)).toBe('https://example.com/x');
  });

  it.each([
    ['AED 3,500', '3500'],
    ['3500 AED', '3500'],
    ['AED 3,500 + VAT', '3500'],
    ['Dhs 1,250.50', '1250.50'],
  ])('parseFee(%j) = %j AED', (fees, price) => {
    expect(parseFee(fees)).toEqual({ price, currency: 'AED' });
  });

  it.each(['', 'Contact us', 'From AED 2,000', 'AED 2,000 – 3,000', 'AED 2,000 or 3,500', 'USD 900', '$900', 'AED 500 per module', 'AED 0'])(
    'parseFee(%j) is null (no Offer)',
    (fees) => {
      expect(parseFee(fees)).toBeNull();
    },
  );

  const input = {
    title: 'Dermaplaning',
    slug: 'dermaplaning',
    description: 'Manual exfoliation.',
    image: '/academy-images/x.png',
    fees: 'AED 1,200',
    duration: '2 days',
    batches: [
      { label: 'March', start_date: '2027-03-01', end_date: '2027-03-02' },
      { label: 'April', start_date: '2027-04-05', end_date: null },
    ],
    faqs: [{ question: 'Who can join?', answer_text: 'Therapists.' }],
  };

  it('Course with provider, one CourseInstance per upcoming batch, and an Offer for a clear fee', () => {
    const ld = courseJsonLd(input, B);
    expect(ld).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: 'Dermaplaning',
      url: 'https://novelle.ae/courses/dermaplaning',
      image: 'https://novelle.ae/academy-images/x.png',
      provider: { '@id': 'https://novelle.ae/#organization' },
      offers: { '@type': 'Offer', price: '1200', priceCurrency: 'AED' },
    });
    const instances = ld.hasCourseInstance as unknown as Record<string, unknown>[];
    expect(instances).toHaveLength(2);
    expect(instances[0]).toMatchObject({ '@type': 'CourseInstance', courseMode: 'Onsite', startDate: '2027-03-01', endDate: '2027-03-02' });
    expect(instances[1]).not.toHaveProperty('endDate');
  });

  it('no Offer for an unclear fee, no instances without batches', () => {
    const ld = courseJsonLd({ ...input, fees: 'From AED 900', batches: [] }, B);
    expect(ld).not.toHaveProperty('offers');
    expect(ld).not.toHaveProperty('hasCourseInstance');
  });

  it('BreadcrumbList and FAQPage (only when FAQs exist)', () => {
    expect(
      breadcrumbJsonLd(
        [
          { name: 'Home', path: '/' },
          { name: 'Courses', path: '/courses' },
          { name: 'Dermaplaning', path: '/courses/dermaplaning' },
        ],
        B,
      ).itemListElement,
    ).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://novelle.ae/' },
      { '@type': 'ListItem', position: 2, name: 'Courses', item: 'https://novelle.ae/courses' },
      { '@type': 'ListItem', position: 3, name: 'Dermaplaning', item: 'https://novelle.ae/courses/dermaplaning' },
    ]);
    expect(faqPageJsonLd([])).toBeNull();
    expect(faqPageJsonLd(input.faqs.map((f) => ({ question: f.question, answer: f.answer_text })))).toMatchObject({
      '@type': 'FAQPage',
      mainEntity: [{ '@type': 'Question', name: 'Who can join?', acceptedAnswer: { '@type': 'Answer', text: 'Therapists.' } }],
    });
    expect(coursePageJsonLd(input, B).map((b) => (b as { '@type': string })['@type'])).toEqual(['Course', 'BreadcrumbList', 'FAQPage']);
    expect(coursePageJsonLd({ ...input, faqs: [] }, B).map((b) => (b as { '@type': string })['@type'])).toEqual(['Course', 'BreadcrumbList']);
  });

  it('serialised JSON-LD can never close its <script>', () => {
    const out = serializeJsonLd({ name: '</script><script>alert(1)</script>' });
    expect(out).not.toContain('</script>');
    expect(JSON.parse(out).name).toBe('</script><script>alert(1)</script>');
  });
});
