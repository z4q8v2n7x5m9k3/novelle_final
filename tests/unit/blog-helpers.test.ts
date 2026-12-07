import { afterEach, describe, expect, it, vi } from 'vitest';
import { dubaiDate, dubaiLocalToUtcIso, utcIsoToDubaiLocal } from '@/lib/time/dubai';
import { postState } from '@/lib/blog/status';
import { canonicalUrl, lengthStatus, robotsOf, seoDescription, seoTitle, truncate } from '@/lib/seo/post';
import { parseVideoUrl, videoEmbedHtml } from '@/lib/blog/embed';
import { estimateReadTime, preparePost } from '@/lib/admin/posts';
import { orderCategories, primaryCategory } from '@/lib/blog/public-view';

describe('Dubai <-> UTC (B-05)', () => {
  it('converts Dubai wall clock to UTC (UTC+4, no DST)', () => {
    expect(dubaiLocalToUtcIso('2026-12-06T10:30')).toBe('2026-12-06T06:30:00.000Z');
    expect(dubaiLocalToUtcIso('2026-07-01T02:00')).toBe('2026-06-30T22:00:00.000Z'); // crosses midnight, summer
  });

  it('round-trips both ways', () => {
    for (const local of ['2026-01-01T00:00', '2026-03-29T03:15', '2026-10-25T23:59']) {
      expect(utcIsoToDubaiLocal(dubaiLocalToUtcIso(local))).toBe(local);
    }
  });

  it.each(['', '2026-02-31T10:00', '2026-13-01T10:00', '2026-12-06T24:00', '2026-12-06 10:00', 'nonsense'])(
    'rejects %j',
    (bad) => {
      expect(dubaiLocalToUtcIso(bad)).toBeNull();
    },
  );

  it('formats UTC instants on the Dubai calendar', () => {
    expect(utcIsoToDubaiLocal('2026-12-06T21:00:00Z')).toBe('2026-12-07T01:00');
    expect(dubaiDate('2026-12-06T21:00:00Z')).toBe('2026-12-07');
    expect(utcIsoToDubaiLocal(null)).toBe('');
    expect(utcIsoToDubaiLocal('garbage')).toBe('');
  });
});

describe('postState (B-04..B-06)', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  it.each([
    [{ status: 'draft', published_at: null, unpublished_at: null }, 'draft'],
    [{ status: 'draft', published_at: '2026-11-01T00:00:00Z', unpublished_at: null }, 'draft'],
    [{ status: 'draft', published_at: '2026-11-01T00:00:00Z', unpublished_at: '2026-11-02T00:00:00Z' }, 'unpublished'],
    [{ status: 'published', published_at: '2026-12-06T12:01:00Z', unpublished_at: null }, 'scheduled'],
    [{ status: 'published', published_at: '2026-12-06T12:00:00Z', unpublished_at: null }, 'published'],
    [{ status: 'published', published_at: null, unpublished_at: null }, 'published'],
  ] as const)('%j -> %s', (post, state) => {
    expect(postState(post, now)).toBe(state);
  });
});

describe('SEO fallbacks (S-01, S-02)', () => {
  const post = { title: 'Laser Safety Basics', slug: 'laser-safety-basics' };
  const long = 'Word '.repeat(80);

  it('title: SEO title, else post title', () => {
    expect(seoTitle(post)).toBe('Laser Safety Basics');
    expect(seoTitle({ ...post, seo_title: '  ' })).toBe('Laser Safety Basics');
    expect(seoTitle({ ...post, seo_title: 'Custom' })).toBe('Custom');
  });

  it('description: SEO description, else excerpt, else body text (max 160)', () => {
    expect(seoDescription({ ...post, seo_description: 'Own', excerpt: 'Ex', body_text: 'Body' })).toBe('Own');
    expect(seoDescription({ ...post, excerpt: 'Ex', body_text: 'Body' })).toBe('Ex');
    expect(seoDescription({ ...post, body_text: 'Body text' })).toBe('Body text');
    const d = seoDescription({ ...post, body_text: long });
    expect(d.length).toBeLessThanOrEqual(160);
    expect(d.endsWith('…')).toBe(true);
    expect(seoDescription(post)).toBe('');
  });

  it('truncate cuts on a word boundary', () => {
    expect(truncate('alpha beta gamma delta', 12)).toBe('alpha beta…');
    expect(truncate('  short  ', 50)).toBe('short');
  });

  it('canonical: own value, else the article URL', () => {
    expect(canonicalUrl(post, 'https://novelle.ae')).toBe('https://novelle.ae/blog/laser-safety-basics');
    expect(canonicalUrl({ ...post, canonical_url: 'https://example.com/x' }, 'https://novelle.ae')).toBe('https://example.com/x');
  });

  it('robots default to index, follow', () => {
    expect(robotsOf(post)).toEqual({ index: true, follow: true });
    expect(robotsOf({ ...post, robots_index: false, robots_follow: null })).toEqual({ index: false, follow: true });
  });

  it('length counters', () => {
    expect(lengthStatus(10, 'title')).toBe('short');
    expect(lengthStatus(55, 'title')).toBe('ok');
    expect(lengthStatus(61, 'title')).toBe('long');
    expect(lengthStatus(140, 'description')).toBe('ok');
    expect(lengthStatus(161, 'description')).toBe('long');
  });
});

describe('video embeds (B-09)', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?t=42', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=42'],
    ['https://youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://m.youtube.com/embed/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://vimeo.com/76979871', 'https://player.vimeo.com/video/76979871'],
  ])('%s -> %s', (input, src) => {
    expect(parseVideoUrl(input)?.src).toBe(src);
  });

  it.each([
    'https://evil.example/watch?v=dQw4w9WgXcQ',
    'javascript:alert(1)',
    'https://www.youtube.com/watch?v=<script>',
    'https://vimeo.com/channels',
    'not a url',
  ])('rejects %s', (bad) => {
    expect(parseVideoUrl(bad)).toBeNull();
  });

  it('builds the responsive wrapper markup', () => {
    const html = videoEmbedHtml(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ')!);
    expect(html).toMatch(/^<div class="video-embed"><iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/);
    expect(html).toContain('title="YouTube video"');
  });
});

describe('preparePost (B-01, B-10, B-15)', () => {
  const MEDIA = 'https://proj.supabase.co/storage/v1/object/public/media/';
  const base = { title: 'Hello', slug: 'hello', content_html: '<p>Body text here</p>' };
  afterEach(() => vi.unstubAllEnvs());

  it('sanitises the body and fills read time', () => {
    const r = preparePost({ ...base, content_html: '<p onclick="x()">Hi<script>alert(1)</script></p>' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.content_html).toBe('<p>Hi</p>');
    expect(r.data.read_time).toBe('1 min read');
  });

  it('rejects a body that is empty after sanitising', () => {
    const r = preparePost({ ...base, content_html: '<script>alert(1)</script>' });
    expect(r).toMatchObject({ ok: false, fieldErrors: { content_html: 'Body is required' } });
  });

  it('requires alt on every inline image', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://proj.supabase.co');
    const r = preparePost({ ...base, content_html: `<p>x</p><img src="${MEDIA}a.webp">` });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors.content_html).toContain('Alternative description');
  });

  it('only accepts images from the media library or the site itself', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://proj.supabase.co');
    expect(preparePost({ ...base, content_html: `<img src="${MEDIA}a.webp" alt="A">` }).ok).toBe(true);
    expect(preparePost({ ...base, content_html: '<img src="/uploads/a.webp" alt="A">' }).ok).toBe(true);
    const r = preparePost({ ...base, content_html: '<img src="https://other.example/a.png" alt="A">' });
    expect(r.ok).toBe(false);
  });

  it('defaults published_at to now when publishing', () => {
    const r = preparePost({ ...base, status: 'published' });
    expect(r.ok && r.data.published_at).toBeTruthy();
    const d = preparePost(base);
    expect(d.ok && d.data.published_at).toBeNull();
  });

  it('returns field errors from the schema', () => {
    const r = preparePost({ ...base, title: '', slug: 'Bad Slug' });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.fieldErrors)).toEqual(expect.arrayContaining(['title', 'slug']));
  });

  it('estimates read time at 200 wpm', () => {
    expect(estimateReadTime('')).toBe('1 min read');
    expect(estimateReadTime('w '.repeat(1000))).toBe('5 min read');
  });
});

describe('public view helpers', () => {
  it('orders categories in the legacy tab order and picks the first', () => {
    expect(orderCategories(['Zeta', 'Skin Science', 'Alpha', 'Laser Therapy', 'Skin Science'])).toEqual([
      'Laser Therapy',
      'Skin Science',
      'Alpha',
      'Zeta',
    ]);
    expect(primaryCategory([{ name: 'Skin Science' }, { name: 'Career Guidance' }])).toBe('Career Guidance');
    expect(primaryCategory([])).toBe('');
  });
});
