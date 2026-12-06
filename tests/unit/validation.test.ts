import { describe, expect, it } from 'vitest';
import {
  MAX_PUBLISHED_COURSES,
  SLUG_PATTERN,
  courseInputSchema,
  parseSetting,
  postInputSchema,
  slugSchema,
  slugify,
} from '@/lib/validation';

const uuid = '0b6d3c1e-7f0a-4c2b-9d7e-1a2b3c4d5e6f';

describe('slugify / slugSchema (B-12)', () => {
  it.each([
    ['Understanding Laser Hair Removal: Safety & Skin Types', 'understanding-laser-hair-removal-safety-and-skin-types'],
    ['  Crème   Brûlée -- Café  ', 'creme-brulee-cafe'],
    ["Men's Grooming and Skincare Practice", 'men-s-grooming-and-skincare-practice'],
    ['---', ''],
  ])('slugify(%j) = %j', (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it('caps length at 120 without a trailing hyphen', () => {
    const s = slugify('a '.repeat(200));
    expect(s.length).toBeLessThanOrEqual(120);
    expect(s.endsWith('-')).toBe(false);
    expect(SLUG_PATTERN.test(s)).toBe(true);
  });

  it.each(['Upper', 'double--hyphen', '-lead', 'trail-', 'sp ace', 'ümlaut', ''])('rejects %j', (bad) => {
    expect(slugSchema.safeParse(bad).success).toBe(false);
  });

  it('accepts a valid slug', () => {
    expect(slugSchema.parse('laser-101')).toBe('laser-101');
  });
});

describe('postInputSchema (B-01, B-10, B-11)', () => {
  const base = { title: 'Hello', slug: 'hello', content_html: '<p>Body</p>' };

  it('applies defaults and normalises empty strings to null', () => {
    const p = postInputSchema.parse({ ...base, excerpt: '   ' });
    expect(p.status).toBe('draft');
    expect(p.excerpt).toBeNull();
    expect(p.category_ids).toEqual([]);
    expect(p.robots_index).toBe(true);
  });

  it('requires title and body', () => {
    const r = postInputSchema.safeParse({ ...base, title: ' ', content_html: '' });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['title', 'content_html']));
  });

  it('requires alt text when a featured image is set', () => {
    const r = postInputSchema.safeParse({ ...base, featured_image_url: '/x.webp' });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].path).toEqual(['featured_image_alt']);
    expect(postInputSchema.safeParse({ ...base, featured_image_url: '/x.webp', featured_image_alt: 'Alt' }).success).toBe(true);
  });

  it('rejects non-https remote images and bad canonical URLs', () => {
    expect(postInputSchema.safeParse({ ...base, featured_image_url: 'http://evil/x.png', featured_image_alt: 'a' }).success).toBe(false);
    expect(postInputSchema.safeParse({ ...base, canonical_url: 'javascript:alert(1)' }).success).toBe(false);
  });

  it('treats blank URL fields from the editor form as not set', () => {
    const p = postInputSchema.parse({ ...base, canonical_url: '', og_image_url: '  ', featured_image_url: '' });
    expect(p.canonical_url).toBeNull();
    expect(p.og_image_url).toBeNull();
    expect(p.featured_image_url).toBeNull();
  });

  it('accepts multiple categories and tags', () => {
    const p = postInputSchema.parse({ ...base, category_ids: [uuid], tag_ids: [uuid] });
    expect(p.category_ids).toHaveLength(1);
  });

  it('requires an offset on published_at', () => {
    expect(postInputSchema.safeParse({ ...base, published_at: '2027-01-01T10:00:00' }).success).toBe(false);
    expect(postInputSchema.safeParse({ ...base, published_at: '2027-01-01T10:00:00+04:00' }).success).toBe(true);
  });
});

describe('courseInputSchema (C-02..C-07)', () => {
  const base = { title: 'Laser', slug: 'laser' };

  it('accepts modules, faqs and batches', () => {
    const c = courseInputSchema.parse({
      ...base,
      fees: 'AED 2,500 + VAT',
      modules: [{ title: 'Intro' }],
      faqs: [{ question: 'Q?', answer_html: '<p>A</p>' }],
      batches: [{ label: 'Jan', start_date: '2027-01-10', end_date: '2027-02-10' }],
    });
    expect(c.modules[0].description_html).toBe('');
    expect(c.fees).toBe('AED 2,500 + VAT');
  });

  it('rejects a batch that ends before it starts', () => {
    const r = courseInputSchema.safeParse({ ...base, batches: [{ label: 'x', start_date: '2027-02-10', end_date: '2027-01-10' }] });
    expect(r.success).toBe(false);
  });

  it('requires hero alt when a hero image is set', () => {
    expect(courseInputSchema.safeParse({ ...base, hero_image_url: '/h.webp' }).success).toBe(false);
  });

  it('exposes the publish cap', () => {
    expect(MAX_PUBLISHED_COURSES).toBe(16);
  });
});

describe('settings', () => {
  it('validates known keys', () => {
    expect(parseSetting('contact.whatsapp', '971507629543')).toBe('971507629543');
    expect(() => parseSetting('contact.whatsapp', '+971 50')).toThrow();
    expect(() => parseSetting('contact.email', 'nope')).toThrow();
    expect(parseSetting('business.info', { legalName: 'X' }).addressConfirmed).toBe(false);
  });
});
