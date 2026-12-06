/**
 * P5 SEO checks on a production build (S-01..S-11): every public route's head, JSON-LD and links;
 * sitemap contents; robots.txt and X-Robots-Tag in production and preview modes; the 404 page.
 * The main test server runs with VERCEL_ENV=production, the second with VERCEL_ENV=preview.
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { readState, serviceClient } from './support/e2e-users';
import { E2E_SLUG_PREFIX, cleanupBlogFixtures, postPayload, runId, staffContext } from './support/blog';

const BRAND = 'Al Novelle';
const PREVIEW = process.env.PREVIEW_BASE_URL!;
const STATIC_ROUTES = ['/', '/about', '/courses', '/blog', '/gallery', '/contact', '/sitemap'];

type Head = {
  title: string;
  description: string | null;
  canonical: string | null;
  robots: string | null;
  h1: number;
  og: Record<string, string>;
  twitter: Record<string, string>;
  jsonld: unknown[];
  links: string[];
};

async function realPublished(table: 'posts' | 'courses', n: number): Promise<string[]> {
  let q = serviceClient().from(table).select('slug').eq('status', 'published').not('slug', 'like', `${E2E_SLUG_PREFIX}%`).eq('robots_index', true);
  if (table === 'posts') q = q.lte('published_at', new Date().toISOString());
  const { data, error } = await q.limit(n);
  if (error) throw new Error(`${table}: ${error.message}`);
  return (data ?? []).map((r) => r.slug as string);
}

/** Every @type in a JSON-LD block (graph members and nested page nodes). */
function typesOf(blocks: unknown[]): string[] {
  const out: string[] = [];
  for (const b of (blocks as unknown[]).flat() as Record<string, unknown>[]) {
    const nodes = Array.isArray(b['@graph']) ? (b['@graph'] as Record<string, unknown>[]) : [b];
    for (const n of nodes) out.push(...([] as string[]).concat(n['@type'] as string | string[]));
  }
  return out;
}

test.describe('SEO: every public route (S-03, S-06..S-10)', () => {
  test('one branded title, unique description, absolute canonical, one H1, OG/Twitter, JSON-LD, no broken links', async ({ page, request: api, baseURL }) => {
    test.setTimeout(240_000);
    const posts = await realPublished('posts', 2);
    const courses = await realPublished('courses', 2);
    expect(posts.length, 'two published posts').toBe(2);
    expect(courses.length, 'two published courses').toBe(2);
    const routes = [...STATIC_ROUTES, ...posts.map((s) => `/blog/${s}`), ...courses.map((s) => `/courses/${s}`)];

    const heads = new Map<string, Head>();
    for (const path of routes) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      heads.set(
        path,
        await page.evaluate(() => {
          const meta = (sel: string) => document.querySelector(sel)?.getAttribute('content') ?? null;
          const group = (prefix: string, attr: 'property' | 'name') =>
            Object.fromEntries(
              [...document.querySelectorAll(`meta[${attr}^="${prefix}"]`)].map((m) => [m.getAttribute(attr)!, m.getAttribute('content') ?? '']),
            );
          return {
            title: document.title,
            description: meta('meta[name="description"]'),
            canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
            robots: meta('meta[name="robots"]'),
            h1: document.querySelectorAll('h1').length,
            og: group('og:', 'property'),
            twitter: group('twitter:', 'name'),
            jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent || 'null')),
            links: [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href')!),
          };
        }),
      );
    }

    const site = new URL(heads.get('/')!.canonical!).origin;
    expect(site).toMatch(/^https?:\/\//);
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    const links = new Set<string>();

    for (const [path, h] of heads) {
      // Title: brand exactly once, unique.
      expect(h.title.match(new RegExp(BRAND, 'gi'))?.length, `${path} title "${h.title}"`).toBe(1);
      expect(titles.has(h.title), `${path} duplicate title`).toBe(false);
      titles.add(h.title);
      // Description: present, unique.
      expect(h.description, `${path} description`).toBeTruthy();
      expect(descriptions.has(h.description!), `${path} duplicate description`).toBe(false);
      descriptions.add(h.description!);
      // Canonical: absolute, no query, no trailing slash.
      expect(h.canonical, `${path} canonical`).toBe(path === '/' ? site : `${site}${path}`);
      expect(h.robots ?? 'index', `${path} robots`).not.toContain('noindex');
      expect(h.h1, `${path} H1 count`).toBe(1);
      // Open Graph + Twitter.
      expect(h.og['og:title'], path).toBeTruthy();
      expect(h.og['og:description'], path).toBeTruthy();
      expect(h.og['og:url'], path).toBe(h.canonical);
      expect(h.og['og:site_name'], path).toBe(BRAND);
      expect(h.og['og:locale'], path).toBe('en_AE');
      expect(['website', 'article'], path).toContain(h.og['og:type']);
      expect(h.og['og:image:alt'], `${path} og:image:alt`).toBeTruthy();
      expect(h.twitter['twitter:card'], path).toBe('summary_large_image');
      const img = h.og['og:image'];
      expect(img, `${path} og:image`).toMatch(/^https?:\/\//);
      const local = img.startsWith(site) ? `${baseURL}${img.slice(site.length)}` : img;
      const imgRes = await api.get(local);
      expect(imgRes.status(), `${path} og:image ${img}`).toBe(200);
      expect(imgRes.headers()['content-type'], `${path} og:image type`).toMatch(/^image\//);
      // JSON-LD: parses (JSON.parse above) and has the expected types.
      const types = typesOf(h.jsonld);
      expect(types, `${path} JSON-LD`).toEqual(expect.arrayContaining(['EducationalOrganization', 'WebSite']));
      expect(types.filter((t) => t === 'EducationalOrganization'), `${path} single organisation`).toHaveLength(1);
      expect(JSON.stringify(h.jsonld), `${path} no review/rating/search markup`).not.toMatch(/AggregateRating|"Review"|SearchAction/);
      if (path === '/') expect(types, path).toContain('FAQPage');
      if (path.startsWith('/blog/')) expect(types, path).toEqual(expect.arrayContaining(['BlogPosting', 'BreadcrumbList']));
      if (path.startsWith('/courses/')) expect(types, path).toEqual(expect.arrayContaining(['Course', 'BreadcrumbList']));
      // Page-level nodes point at the organisation by @id.
      for (const block of (h.jsonld as unknown[]).flat() as Record<string, unknown>[]) {
        if (block['@type'] === 'BlogPosting') expect(block.publisher, path).toEqual({ '@id': `${site}/#organization` });
        if (block['@type'] === 'Course') expect(block.provider, path).toEqual({ '@id': `${site}/#organization` });
      }
      for (const l of h.links) {
        const clean = l.split('#')[0];
        // Throwaway posts/courses from parallel CMS suites may vanish mid-crawl.
        if (clean && !clean.includes(`/${E2E_SLUG_PREFIX}`)) links.add(clean);
      }
    }

    const broken: string[] = [];
    for (const l of links) {
      const res = await api.get(l, { maxRedirects: 5 });
      if (res.status() >= 400) broken.push(`${l} → ${res.status()}`);
    }
    expect(broken, 'broken internal links').toEqual([]);
  });

  test('404 page: noindex, links to courses and blog, site design', async ({ page }) => {
    const res = await page.goto('/this-page-does-not-exist');
    expect(res?.status()).toBe(404);
    await expect(page.getByTestId('not-found')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.getByTestId('not-found').locator('a[href="/courses"]')).toBeVisible();
    await expect(page.getByTestId('not-found').locator('a[href="/blog"]')).toBeVisible();
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('footer')).toBeVisible();
  });
});

test.describe('sitemap.xml (S-04)', () => {
  const run = runId();
  test.afterAll(async () => cleanupBlogFixtures(run));

  test('lists published items with lastmod; excludes drafts, future posts, noindex posts and admin', async ({ browser, baseURL }) => {
    const state = readState();
    test.skip(!state, 'needs the e2e users');
    const ctx = await staffContext(browser, state!.admin, baseURL);
    const api = ctx.request;
    const make = async (suffix: string, extra: Record<string, unknown>) => {
      const res = await api.post('/api/admin/posts', { data: { post: postPayload(`${E2E_SLUG_PREFIX}${run}-${suffix}`, extra) } });
      expect(res.status(), suffix).toBe(201);
      return `${E2E_SLUG_PREFIX}${run}-${suffix}`;
    };
    const live = await make('live', { status: 'published' });
    const draft = await make('draft', { status: 'draft' });
    const future = await make('future', { status: 'published', published_at: new Date(Date.now() + 7 * 86_400_000).toISOString() });
    const hidden = await make('noindex', { status: 'published', robots_index: false });
    await ctx.close();

    let xml = '';
    await expect
      .poll(async () => {
        xml = await (await request.newContext({ baseURL })).get('/sitemap.xml').then((r) => r.text());
        return xml.includes(`/blog/${live}</loc>`);
      }, { timeout: 30_000 })
      .toBe(true);
    for (const slug of [draft, future, hidden]) expect(xml, slug).not.toContain(`/blog/${slug}<`);
    expect(xml).not.toContain('/admin');
    expect(xml).not.toContain('/api/');
    for (const slug of await realPublished('courses', 2)) expect(xml).toContain(`/courses/${slug}</loc>`);
    for (const slug of await realPublished('posts', 2)) expect(xml).toContain(`/blog/${slug}</loc>`);
    for (const path of ['/about', '/courses', '/blog', '/gallery', '/contact']) expect(xml).toContain(`${path}</loc>`);
    // Real lastmod values (ISO dates), one per URL.
    const urls = xml.match(/<url>/g)?.length ?? 0;
    const lastmods = xml.match(/<lastmod>\d{4}-\d{2}-\d{2}T[^<]+<\/lastmod>/g)?.length ?? 0;
    expect(lastmods).toBe(urls);
  });
});

test.describe('robots.txt and X-Robots-Tag (S-05)', () => {
  test('production: crawlable, /admin and /api disallowed, sitemap linked; public pages carry no noindex header', async ({ request: api }) => {
    const robots = await (await api.get('/robots.txt')).text();
    expect(robots).toMatch(/User-Agent: \*/i);
    expect(robots).toMatch(/^Allow: \/$/m);
    expect(robots).toMatch(/^Disallow: \/admin$/m);
    expect(robots).toMatch(/^Disallow: \/api\/$/m);
    expect(robots).toMatch(/^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m);
    expect(robots).not.toMatch(/^Disallow: \/$/m);
    for (const path of ['/', '/blog', '/courses', '/sitemap.xml']) {
      const res = await api.get(path);
      expect(res.headers()['x-robots-tag'], path).toBeUndefined();
    }
    // Admin and preview responses stay noindex.
    expect((await api.get('/admin/login')).headers()['x-robots-tag']).toMatch(/noindex/);
    expect((await api.get('/api/admin/posts')).headers()['x-robots-tag']).toMatch(/noindex/);
    expect((await api.get('/api/admin/preview?type=post&id=x', { maxRedirects: 0 })).headers()['x-robots-tag']).toMatch(/noindex/);
  });

  test('preview deployment: disallow everything, every response noindex', async () => {
    const api: APIRequestContext = await request.newContext({ baseURL: PREVIEW });
    const robots = await (await api.get('/robots.txt')).text();
    expect(robots).toMatch(/^Disallow: \/$/m);
    expect(robots).not.toMatch(/^Allow:/m);
    expect(robots).not.toMatch(/Sitemap:/);
    for (const path of ['/', '/blog', '/courses', '/contact', '/sitemap.xml', '/robots.txt', '/api/courses', '/admin/login', '/og/default.png', '/nope-404']) {
      const res = await api.get(path, { maxRedirects: 0 });
      expect(res.headers()['x-robots-tag'], path).toMatch(/noindex/);
    }
    await api.dispose();
  });
});

test.describe('legacy URLs keep working (S-04)', () => {
  test('URLs from main still resolve (200 or 308 to the new address)', async ({ request: api }) => {
    for (const p of ['/', '/about', '/courses', '/gallery', '/contact', '/blog', '/sitemap', '/sitemap.xml', '/robots.txt']) {
      const res = await api.get(p, { maxRedirects: 0 });
      expect([200, 308], p).toContain(res.status());
    }
    const legacy = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', '..', 'data', 'blogs.json'), 'utf8')) as { slug: string }[];
    for (const { slug } of legacy) {
      const res = await api.get(`/blog/${slug}`, { maxRedirects: 0 });
      expect([200, 308], `/blog/${slug}`).toContain(res.status());
    }
  });
});
