/** Pure helpers behind the QA fixes (B-11, C-02, C-13, S-01, S-06, D-06). */
import { describe, expect, it } from 'vitest';
import { publishedAtFor } from '@/lib/blog/publish-date';
import { renderHtml, sanitizeHtml } from '@/lib/sanitize';
import { isAcademyName } from '@/lib/seo/academy-name';
import { DEFAULT_SETTINGS, PAGE_SEO_DEFAULTS } from '@/lib/settings/defaults';
import { mapEmbedUrl } from '@/lib/settings/format';
import { courseInputSchema } from '@/lib/validation/course';
import { postInputSchema } from '@/lib/validation/post';
import { settingsSchemas } from '@/lib/validation/settings';
import { diffLiveData } from '../e2e/support/live-data';

describe('publishedAtFor (B-11): Dubai in, UTC out', () => {
  const now = Date.parse('2026-12-07T08:00:00.000Z');
  const nowIso = '2026-12-07T08:00:00.000Z';
  const past = '2026-01-15T09:30'; // Dubai
  const pastIso = '2026-01-15T05:30:00.000Z';
  const future = '2027-01-15T09:30';
  const futureIso = '2027-01-15T05:30:00.000Z';
  const saved = '2026-02-01T10:00:12.345678+00:00';
  const savedLocal = '2026-02-01T14:00';

  it.each([
    ['draft keeps a past date', 'draft', past, null, pastIso],
    ['draft keeps a future date', 'draft', future, null, futureIso],
    ['draft with no date has none', 'draft', '', null, null],
    ['draft: clearing the date clears it', 'draft', '', saved, null],
    ['publish keeps a past date (backdating)', 'publish', past, null, pastIso],
    ['publish with no date is now', 'publish', '', null, nowIso],
    ['publish with a future date (Publish now on a scheduled post) is now', 'publish', future, futureIso, nowIso],
    ['schedule uses the future date', 'schedule', future, null, futureIso],
    ['update uses the chosen date', 'update', past, saved, pastIso],
    ['update with no date keeps the saved one', 'update', '', saved, saved],
    ['an untouched input keeps the saved instant to the microsecond', 'update', savedLocal, saved, saved],
    ['unpublish keeps the date', 'unpublish', savedLocal, saved, saved],
  ] as const)('%s', (_name, action, local, savedAt, expected) => {
    expect(publishedAtFor(action, local, savedAt, now)).toBe(expected);
  });
});

describe('renderHtml (C-02): the page title is the only H1', () => {
  it('turns h1 into h2 for public pages; storage keeps h1', () => {
    expect(renderHtml('<h1 class="x">A</h1><p>b</p><H1>C</H1>')).toBe('<h2>A</h2><p>b</p><h2>C</h2>');
    expect(sanitizeHtml('<h1>A</h1>')).toBe('<h1>A</h1>');
    expect(renderHtml('<p>about &lt;h1&gt; tags</p>')).toBe('<p>about &lt;h1&gt; tags</p>');
  });
});

describe('isAcademyName (S-06)', () => {
  it.each(['Novelle Academy', 'Al Novelle', 'al novelle academy', DEFAULT_SETTINGS['business.info'].legalName])('%s is the academy', (name) => {
    expect(isAcademyName(name, DEFAULT_SETTINGS)).toBe(true);
  });
  it.each(['Dr Seeta Yadav', 'Novelle Smith', 'Aisha Al Mansoori'])('%s is a person', (name) => {
    expect(isAcademyName(name, DEFAULT_SETTINGS)).toBe(false);
  });
});

describe('contact map', () => {
  const schema = settingsSchemas['contact.map_embed_url'];
  it('accepts only a Google Maps embed address, or nothing', () => {
    expect(schema.parse('')).toBeNull();
    expect(schema.parse(DEFAULT_SETTINGS['contact.map_embed_url'])).toBe(DEFAULT_SETTINGS['contact.map_embed_url']);
    for (const bad of ['https://evil.example/maps/embed?pb=1', 'https://www.google.com.evil.example/maps/embed?pb=1', 'http://www.google.com/maps/embed?pb=1', 'https://www.google.com/maps/place/x', 'javascript:alert(1)', 'https://www.google.com/maps/embed?pb=1"onload="x']) {
      expect(schema.safeParse(bad).success, bad).toBe(false);
    }
  });
  it('setting → confirmed coordinates → no map', () => {
    const info = { ...DEFAULT_SETTINGS['business.info'], latitude: 24.49, longitude: 54.37 };
    expect(mapEmbedUrl(DEFAULT_SETTINGS)).toBe(DEFAULT_SETTINGS['contact.map_embed_url']);
    expect(mapEmbedUrl({ 'contact.map_embed_url': null, 'business.info': { ...info, addressConfirmed: true } })).toBe('https://www.google.com/maps?q=24.49,54.37&output=embed');
    expect(mapEmbedUrl({ 'contact.map_embed_url': null, 'business.info': info })).toBeNull();
  });
});

it('every default page description is 120 to 160 characters (S-01)', () => {
  for (const [page, seo] of Object.entries(PAGE_SEO_DEFAULTS)) {
    expect(seo.description.length, page).toBeGreaterThanOrEqual(120);
    expect(seo.description.length, page).toBeLessThanOrEqual(160);
  }
});

it.each([
  ['post', postInputSchema, { title: 'T', slug: 't', content_html: '<p>x</p>' }],
  ['course', courseInputSchema, { title: 'T', slug: 't' }],
] as const)('%s: a social share image needs alt text (C-13)', (_n, schema, base) => {
  const image = { ...base, og_image_url: '/og/default.png' };
  expect(schema.safeParse({ ...image, og_image_alt: 'A' }).success).toBe(true);
  expect(schema.safeParse({ ...image, og_image_alt: ' ' }).error?.issues[0].path).toEqual(['og_image_alt']);
});

describe('live-data guard (D-06)', () => {
  const before = { site_settings: [{ key: 'a', value: 1 }, { key: 'b', value: { x: 1 } }], posts: [{ id: '1', slug: 'p' }] };
  it('is silent when identical', () => expect(diffLiveData(before, structuredClone(before))).toEqual([]));
  it('names every change, addition and loss, without values', () => {
    const after = { site_settings: [{ key: 'a', value: 2 }, { key: 'c', value: 3 }], posts: [{ id: '1', slug: 'p' }] };
    expect(diffLiveData(before, after)).toEqual(['site_settings: "a" changed (value)', 'site_settings: "b" is missing', 'site_settings: "c" was added']);
  });
});
