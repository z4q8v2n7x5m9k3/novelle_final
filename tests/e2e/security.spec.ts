/**
 * P6 security headers: values per deployment, and zero Content-Security-Policy violations on every
 * public page, every admin page, an image upload and a previewed post with video embeds. The blog,
 * course and settings suites also assert zero violations for the flows they drive (TinyMCE).
 */
import { expect, test, type Page } from '@playwright/test';
import { missingServiceRole, readState } from './support/e2e-users';
import { E2E_FILE_PREFIX, cleanupBlogFixtures, postPayload, runId, samplePng, staffContext } from './support/blog';
import { watchCsp } from './support/csp';

const PUBLIC = ['/', '/about', '/courses', '/gallery', '/contact', '/blog', '/sitemap', '/no-such-page'];
const ADMIN = ['', '/blog', '/blog/new', '/courses', '/courses/new', '/media', '/authors', '/trainers', '/categories', '/tags', '/seo', '/settings', '/users', '/account', '/no-such-page'];

async function visit(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'load' });
  // Scroll through, so lazy images and the map load too.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
  });
  await page.waitForTimeout(300);
}

test('headers: public allowlist, admin nonce, HSTS only in production', async ({ request }) => {
  const home = (await request.get('/')).headers();
  expect(home['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(home['content-security-policy']).toContain("script-src 'self' 'unsafe-inline'");
  expect(home).toMatchObject({
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'strict-transport-security': 'max-age=63072000',
  });
  expect(home['x-powered-by']).toBeUndefined();

  const nonceOf = async () => /'nonce-([^']+)'/.exec((await request.get('/admin/login')).headers()['content-security-policy'])?.[1];
  const [a, b] = [await nonceOf(), await nonceOf()];
  expect(a).toBeTruthy();
  expect(a).not.toBe(b);

  const preview = (await request.get(`${process.env.PREVIEW_BASE_URL}/`)).headers();
  expect(preview['strict-transport-security']).toBeUndefined();
  expect(preview['content-security-policy']).toBe(home['content-security-policy']);
});

test('the watcher sees a violation when there is one', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const violations = watchCsp(context);
  const page = await context.newPage();
  await page.goto('/admin/login');
  await page.evaluate(() => {
    const img = document.createElement('img');
    img.src = 'https://blocked.example/x.png';
    document.body.append(img);
  });
  await expect.poll(() => violations.length).toBeGreaterThan(0);
  await context.close();
});

test('public pages: no CSP violations', async ({ browser, baseURL, request }) => {
  test.setTimeout(180_000);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const first = (prefix: string) => new RegExp(`<loc>[^<]*(${prefix}/[^<]+)</loc>`).exec(sitemap)?.[1];
  const extra = [first('/courses'), first('/blog')].filter((p): p is string => Boolean(p));
  expect(extra).toHaveLength(2);

  const context = await browser.newContext({ baseURL });
  const violations = watchCsp(context);
  const page = await context.newPage();
  for (const path of [...PUBLIC, ...extra, '/admin/login', '/admin/forgot-password']) await visit(page, path);
  await page.goto('/contact');
  await expect(page.locator('iframe[src^="https://www.google.com/maps"]')).toBeAttached();
  expect(violations).toEqual([]);
  await context.close();
});

test('admin: every page, an upload, and a preview with YouTube and Vimeo embeds: no CSP violations', async ({ browser, baseURL }) => {
  test.skip(Boolean(missingServiceRole()), 'needs the service role');
  test.setTimeout(300_000);
  const run = runId();
  const context = await staffContext(browser, readState()!.securityAdmin, baseURL);
  const violations = watchCsp(context);
  try {
    const page = await context.newPage();
    for (const path of ADMIN) await visit(page, `/admin${path}`);
    await page.goto('/admin/no-such-page');
    await expect(page.getByTestId('not-found')).toBeVisible();

    await page.goto('/admin/media');
    await page
      .getByTestId('media-file-input')
      .first()
      .setInputFiles({ name: `${E2E_FILE_PREFIX}-${run}-csp.png`, mimeType: 'image/png', buffer: await samplePng() });
    await expect(page.getByText('Uploaded', { exact: true })).toBeVisible({ timeout: 30_000 });

    const res = await context.request.post('/api/admin/posts', {
      data: {
        post: postPayload(`e2e-${run}-csp`, {
          content_html:
            '<p>Videos</p><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe><iframe src="https://player.vimeo.com/video/76979871"></iframe>',
        }),
      },
    });
    expect(res.status()).toBe(201);
    const { post } = await res.json();
    await visit(page, `/admin/blog/${post.id}`); // TinyMCE with live embeds
    await expect(page.locator('.tox-edit-area iframe')).toBeVisible();
    await visit(page, `/api/admin/preview?type=post&id=${post.id}`);
    await expect(page.getByTestId('preview-banner')).toBeVisible();
    await expect(page.locator('.video-embed iframe')).toHaveCount(2);
    expect(violations).toEqual([]);
  } finally {
    await context.close();
    await cleanupBlogFixtures(run);
  }
});
