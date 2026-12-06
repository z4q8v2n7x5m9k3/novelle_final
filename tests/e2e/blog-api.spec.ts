/**
 * Blog CMS and media API contract (B-01, B-11, B-12, M-01..M-04, A-04): every new admin route
 * answers 401 without a session (auth.spec.ts), 403 for a session that may not use it, 400 with
 * field errors for bad input, 409 for stale writes / slug clashes / images in use, and 2xx for a
 * content editor. Runs once, in the blog-cms project, after the visual suite.
 */
import { expect, test, type APIRequestContext, type BrowserContext } from '@playwright/test';
import { missingServiceRole, readState, type E2EState } from './support/e2e-users';
import { E2E_FILE_PREFIX, cleanupBlogFixtures, postPayload, runId, samplePng, staffContext } from './support/blog';

const missing = missingServiceRole();
const NIL = '00000000-0000-4000-8000-000000000000';

test.describe.configure({ mode: 'serial' });

function users(): E2EState {
  const state = readState();
  if (!state) throw new Error('e2e users were not created by global setup');
  return state;
}

let editor: BrowserContext;
let api: APIRequestContext;
const run = runId();

test.beforeAll(async ({ browser, baseURL }) => {
  test.skip(Boolean(missing), missing ?? '');
  await cleanupBlogFixtures(run);
  editor = await staffContext(browser, users().editor, baseURL);
  api = editor.request;
});

test.afterAll(async () => {
  await editor?.close();
  if (!missing) await cleanupBlogFixtures(run);
});

test('a password-only session (MFA pending) gets 403 on every blog and media route', async ({ browser, baseURL }) => {
  const mfa = await staffContext(browser, users().mfa, baseURL);
  const routes: [string, string][] = [
    ['GET', '/api/admin/posts'],
    ['POST', '/api/admin/posts'],
    ['GET', `/api/admin/posts/${NIL}`],
    ['PUT', `/api/admin/posts/${NIL}`],
    ['DELETE', `/api/admin/posts/${NIL}`],
    ['POST', `/api/admin/posts/${NIL}/duplicate`],
    ['GET', '/api/admin/posts/slug-check?slug=x'],
    ['GET', `/api/admin/preview?type=post&id=${NIL}`],
    ['GET', '/api/admin/preview/exit'],
    ['GET', '/api/admin/media'],
    ['POST', '/api/admin/media'],
    ['GET', `/api/admin/media/${NIL}`],
    ['PATCH', `/api/admin/media/${NIL}`],
    ['DELETE', `/api/admin/media/${NIL}`],
    ...(['authors', 'categories', 'tags'] as const).flatMap((k): [string, string][] => [
      ['GET', `/api/admin/${k}`],
      ['POST', `/api/admin/${k}`],
      ['PATCH', `/api/admin/${k}/${NIL}`],
      ['DELETE', `/api/admin/${k}/${NIL}`],
    ]),
  ];
  for (const [method, url] of routes) {
    const res = await mfa.request.fetch(url, { method, data: method === 'GET' || method === 'DELETE' ? undefined : {}, maxRedirects: 0 });
    expect(res.status(), `${method} ${url}`).toBe(403);
  }
  await mfa.close();
});

test('posts: 400 with field errors, 415 for non-JSON', async () => {
  const bad = await api.post('/api/admin/posts', { data: { post: { title: '', slug: 'Not A Slug', content_html: '' } } });
  expect(bad.status()).toBe(400);
  const body = await bad.json();
  expect(body.code).toBe('VALIDATION');
  expect(Object.keys(body.fieldErrors)).toEqual(expect.arrayContaining(['title', 'slug', 'content_html']));

  const noAlt = await api.post('/api/admin/posts', {
    data: { post: postPayload(`e2e-${run}-noalt`, { featured_image_url: '/uploads/blog-placeholder.svg' }) },
  });
  expect(noAlt.status()).toBe(400);
  expect((await noAlt.json()).fieldErrors).toHaveProperty('featured_image_alt');

  const foreignImage = await api.post('/api/admin/posts', {
    data: { post: postPayload(`e2e-${run}-foreign`, { content_html: '<p>x</p><img src="https://evil.example/a.png" alt="a">' }) },
  });
  expect(foreignImage.status()).toBe(400);
  expect((await foreignImage.json()).fieldErrors).toHaveProperty('content_html');

  const form = await api.post('/api/admin/posts', { form: { title: 'x' } });
  expect(form.status()).toBe(415);
});

test('posts: content editor can create, read, update, duplicate and delete; stale writes get 409', async () => {
  const slug = `e2e-${run}-api`;
  const created = await api.post('/api/admin/posts', { data: { post: postPayload(slug) } });
  expect(created.status()).toBe(201);
  const { post } = await created.json();
  expect(post.slug).toBe(slug);

  const dupSlug = await api.post('/api/admin/posts', { data: { post: postPayload(slug) } });
  expect(dupSlug.status()).toBe(400);
  expect((await dupSlug.json()).fieldErrors).toHaveProperty('slug');

  const check = await (await api.get(`/api/admin/posts/slug-check?slug=${slug}`)).json();
  expect(check.available).toBe(false);
  expect((await (await api.get(`/api/admin/posts/slug-check?slug=${slug}&id=${post.id}`)).json()).available).toBe(true);

  const got = await api.get(`/api/admin/posts/${post.id}`);
  expect(got.status()).toBe(200);

  const missingVersion = await api.put(`/api/admin/posts/${post.id}`, { data: { post: postPayload(slug) } });
  expect(missingVersion.status()).toBe(400);
  expect((await missingVersion.json()).fieldErrors).toHaveProperty('expected_updated_at');

  const first = await api.put(`/api/admin/posts/${post.id}`, {
    data: { post: postPayload(slug, { title: 'E2E first save' }), expected_updated_at: post.updated_at },
  });
  expect(first.status()).toBe(200);
  const stale = await api.put(`/api/admin/posts/${post.id}`, {
    data: { post: postPayload(slug, { title: 'E2E stale save' }), expected_updated_at: post.updated_at },
  });
  expect(stale.status()).toBe(409);
  expect((await stale.json()).code).toBe('STALE');

  const dup = await api.post(`/api/admin/posts/${post.id}/duplicate`, { data: {} });
  expect(dup.status()).toBe(201);
  const copy = (await dup.json()).post;
  expect(copy.slug).toBe(`${slug}-copy`);
  expect(copy.status).toBe('draft');

  for (const id of [copy.id, post.id]) {
    expect((await api.delete(`/api/admin/posts/${id}`)).status()).toBe(204);
  }
  expect((await api.get(`/api/admin/posts/${post.id}`)).status()).toBe(404);
  expect((await api.put(`/api/admin/posts/${post.id}`, { data: { post: postPayload(slug), expected_updated_at: post.updated_at } })).status()).toBe(404);
});

test('preview: 400 for bad parameters, 404 for an unknown post', async () => {
  expect((await api.get('/api/admin/preview?type=course&id=x', { maxRedirects: 0 })).status()).toBe(400);
  expect((await api.get(`/api/admin/preview?type=post&id=${NIL}`, { maxRedirects: 0 })).status()).toBe(404);
});

for (const kind of ['categories', 'tags', 'authors'] as const) {
  test(`${kind}: CRUD, 400 field errors and 409 slug clash`, async () => {
    const slug = `e2e-${run}-${kind}`;
    const bad = await api.post(`/api/admin/${kind}`, { data: { name: '', slug: 'Bad Slug' } });
    expect(bad.status()).toBe(400);
    expect(Object.keys((await bad.json()).fieldErrors)).toEqual(expect.arrayContaining(['name', 'slug']));

    const created = await api.post(`/api/admin/${kind}`, { data: { name: `E2E ${kind}`, slug } });
    expect(created.status()).toBe(201);
    const { item } = await created.json();

    const clash = await api.post(`/api/admin/${kind}`, { data: { name: 'Other', slug } });
    expect(clash.status()).toBe(409);
    expect((await clash.json()).fieldErrors).toHaveProperty('slug');

    const renamed = await api.patch(`/api/admin/${kind}/${item.id}`, { data: { name: `E2E ${kind} renamed`, slug } });
    expect(renamed.status()).toBe(200);

    const list = await (await api.get(`/api/admin/${kind}`)).json();
    expect(list.items.some((i: { id: string; postCount: number }) => i.id === item.id && i.postCount === 0)).toBe(true);

    expect((await api.delete(`/api/admin/${kind}/${item.id}`)).status()).toBe(204);
    expect((await api.patch(`/api/admin/${kind}/not-a-uuid`, { data: { name: 'x', slug } })).status()).toBe(404);
  });
}

test('media: upload converts to WebP; bad files get 400; an image in use cannot be deleted (409)', async () => {
  const png = await samplePng(2400, 1200);
  const up = await api.post('/api/admin/media', {
    multipart: { file: { name: `${E2E_FILE_PREFIX}-${run}-ok.png`, mimeType: 'image/png', buffer: png }, alt: 'E2E test image' },
  });
  expect(up.status()).toBe(201);
  const media = await up.json();
  expect(media.url).toMatch(/\/storage\/v1\/object\/public\/media\/\d{4}\/\d{2}\/[0-9a-f-]{36}-e2e-upload-[0-9a-f]+-ok\.webp$/);
  expect(media.width).toBe(2000);
  const file = await api.get(media.url);
  expect(file.headers()['content-type']).toBe('image/webp');

  const fake = await api.post('/api/admin/media', {
    multipart: { file: { name: `${E2E_FILE_PREFIX}-fake.png`, mimeType: 'image/png', buffer: Buffer.from('<html>not an image</html>') } },
  });
  expect(fake.status()).toBe(400);
  expect((await fake.json()).fieldErrors).toHaveProperty('file');

  const svg = await api.post('/api/admin/media', {
    multipart: { file: { name: `${E2E_FILE_PREFIX}.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') } },
  });
  expect(svg.status()).toBe(400);

  const huge = await api.post('/api/admin/media', {
    multipart: { file: { name: `${E2E_FILE_PREFIX}-big.png`, mimeType: 'image/png', buffer: Buffer.alloc(9 * 1024 * 1024, 1) } },
  });
  expect(huge.status()).toBe(400);
  expect((await huge.json()).code).toBe('TOO_LARGE');

  const noFile = await api.post('/api/admin/media', { multipart: { alt: 'x' } });
  expect(noFile.status()).toBe(400);

  const altTooLong = await api.patch(`/api/admin/media/${media.id}`, { data: { alt: 'x'.repeat(301) } });
  expect(altTooLong.status()).toBe(400);
  expect((await altTooLong.json()).fieldErrors).toHaveProperty('alt');
  expect((await api.patch(`/api/admin/media/${media.id}`, { data: { alt: 'E2E updated alt' } })).status()).toBe(200);

  // Use it as a featured image, then try to delete it.
  const slug = `e2e-${run}-media`;
  const created = await api.post('/api/admin/posts', {
    data: { post: postPayload(slug, { featured_image_url: media.url, featured_image_alt: 'E2E' }) },
  });
  expect(created.status()).toBe(201);
  const { post } = await created.json();

  const usage = await (await api.get(`/api/admin/media/${media.id}`)).json();
  expect(usage.usage.length).toBeGreaterThan(0);
  const blocked = await api.delete(`/api/admin/media/${media.id}`);
  expect(blocked.status()).toBe(409);
  expect((await blocked.json()).code).toBe('IN_USE');

  expect((await api.delete(`/api/admin/posts/${post.id}`)).status()).toBe(204);
  expect((await api.delete(`/api/admin/media/${media.id}`)).status()).toBe(204);
  expect((await api.delete(`/api/admin/media/${media.id}`)).status()).toBe(404);
});
