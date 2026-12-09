/**
 * Blog CMS end to end (B-01..B-15, S-01, S-02, M-04), against the configured Supabase project with
 * throwaway accounts. A content editor builds a full post in the real TinyMCE editor, previews the
 * draft, publishes, schedules, renames, unpublishes and deletes; XSS never reaches public HTML;
 * concurrent edits show the conflict dialog; unsaved changes warn before leaving.
 * Runs in the blog-cms project, after the visual suite, so published test posts never appear in
 * baseline screenshots. Everything created is removed in afterAll.
 */
import { expect, test, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { missingServiceRole, readState, serviceClient, type E2EState } from './support/e2e-users';
import { E2E_FILE_PREFIX, cleanupBlogFixtures, postPayload, runId, samplePng, staffContext } from './support/blog';
import { expectNoCspViolations } from './support/csp';

const missing = missingServiceRole();
test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 20_000 });

function users(): E2EState {
  const state = readState();
  if (!state) throw new Error('e2e users were not created by global setup');
  return state;
}

const run = runId();
const SLUG = `e2e-${run}-full-post`;
const TITLE = `E2E full post ${run}`;
const YT_ID = 'dQw4w9WgXcQ';

let ctx: BrowserContext;
let api: APIRequestContext;
let fx: {
  categories: { id: string; name: string }[];
  tags: { id: string; name: string }[];
  author: { id: string; name: string };
  featured: { id: string; url: string };
  inline: { id: string; url: string };
};
let postId = '';

/** A signed-out visitor (no cookies, no draft mode). */
async function publicStatus(request: APIRequestContext, path: string): Promise<number> {
  return (await request.get(path, { maxRedirects: 0, headers: { 'Cache-Control': 'no-cache' } })).status();
}

function editorFrame(page: Page) {
  return page.frameLocator('.tox-edit-area iframe');
}

async function toolbar(page: Page, name: string) {
  await page.locator('.tox-toolbar__group').getByRole('button', { name, exact: true }).click();
}

async function setBlock(page: Page, block: 'Paragraph' | 'Heading 2' | 'Heading 3') {
  await page.locator('.tox-tbtn--bespoke').first().click();
  await page.getByRole('menuitemcheckbox', { name: block, exact: true }).click();
}

/** TinyMCE dialog list boxes are buttons with a popup menu, not native selects. */
async function chooseListbox(page: Page, label: string, option: string) {
  await page.locator('.tox-dialog').getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('listbox').getByRole('option', { name: option, exact: true }).click();
}

async function insertLink(page: Page, url: string, text: string, opts: { newTab?: boolean; rel: string }) {
  await toolbar(page, 'Insert/edit link');
  const dialog = page.locator('.tox-dialog');
  await dialog.getByLabel('URL').fill(url);
  await dialog.getByLabel('Text to display').fill(text);
  if (opts.newTab) await chooseListbox(page, 'Open link in…', 'New tab');
  await chooseListbox(page, 'Rel', opts.rel);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
}

test.beforeAll(async ({ browser, baseURL }) => {
  test.skip(Boolean(missing), missing ?? '');
  await cleanupBlogFixtures(run);
  ctx = await staffContext(browser, users().editor, baseURL);
  api = ctx.request;

  const term = async (kind: 'categories' | 'tags' | 'authors', name: string, slug: string) => {
    const res = await api.post(`/api/admin/${kind}`, { data: { name, slug } });
    expect(res.status(), `${kind} ${slug}`).toBe(201);
    return (await res.json()).item as { id: string; name: string };
  };
  const upload = async (label: string, alt: string) => {
    const res = await api.post('/api/admin/media', {
      multipart: { file: { name: `${E2E_FILE_PREFIX}-${run}-${label}.png`, mimeType: 'image/png', buffer: await samplePng() }, alt },
    });
    expect(res.status()).toBe(201);
    return (await res.json()) as { id: string; url: string };
  };
  fx = {
    categories: [await term('categories', `E2E Cat A ${run}`, `e2e-${run}-cat-a`), await term('categories', `E2E Cat B ${run}`, `e2e-${run}-cat-b`)],
    tags: [await term('tags', `e2etaga${run}`, `e2e-${run}-tag-a`), await term('tags', `e2etagb${run}`, `e2e-${run}-tag-b`)],
    author: await term('authors', `E2E Author ${run}`, `e2e-${run}-author`),
    featured: await upload('featured', 'E2E featured image'),
    inline: await upload('inline', 'E2E inline image'),
  };
});

test.afterAll(async () => {
  await ctx?.close();
  if (!missing) await cleanupBlogFixtures(run);
  expectNoCspViolations();
});

test('editor builds a full post in TinyMCE and saves a draft', async () => {
  test.setTimeout(180_000);
  const page = await ctx.newPage();
  await page.goto('/admin/blog/new');
  await page.getByLabel('Title', { exact: true }).fill(TITLE);
  await expect(page.getByLabel('Slug', { exact: true })).toHaveValue(`e2e-full-post-${run}`);
  await page.getByLabel('Slug', { exact: true }).fill(SLUG);

  const body = editorFrame(page).locator('body');
  await expect(body).toBeVisible();
  await body.click();

  await setBlock(page, 'Heading 2');
  await page.keyboard.type('Section heading two');
  await page.keyboard.press('Enter');
  await setBlock(page, 'Heading 3');
  await page.keyboard.type('Sub heading three');
  await page.keyboard.press('Enter');
  await setBlock(page, 'Paragraph');
  await page.keyboard.type('Plain text then ');
  await page.keyboard.press('ControlOrMeta+b');
  await page.keyboard.type('bold words');
  await page.keyboard.press('ControlOrMeta+b');
  await page.keyboard.type(' and back. ');
  await insertLink(page, 'https://example.com/partner', 'partner link', { newTab: true, rel: 'nofollow' });
  await page.keyboard.type(' and ');
  await insertLink(page, 'https://example.com/sponsor', 'sponsor link', { rel: 'sponsored' });
  await page.keyboard.press('Enter');

  await toolbar(page, 'Bullet list');
  await page.keyboard.type('First point');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second point');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // leave the list
  await toolbar(page, 'Blockquote');
  await page.keyboard.type('A quoted line.');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // leave the quote

  // Inline image from the media library, with alt text, centred.
  await toolbar(page, 'Insert/edit image');
  const imgDialog = page.locator('.tox-dialog');
  await imgDialog.getByRole('button', { name: /Browse/ }).click();
  const picker = page.getByTestId('media-picker');
  await picker.getByLabel('Search images').fill(`${run}-inline`);
  // Wait for the search to apply: pick the tile whose name matches, not whatever was first.
  await picker.getByTestId('media-tile').filter({ hasText: `${run}-inline` }).first().click();
  await expect(picker.getByLabel('Alt text')).toHaveValue('E2E inline image');
  await picker.getByRole('button', { name: 'Use image' }).click();
  await expect(imgDialog.getByLabel('Alternative description')).toHaveValue('E2E inline image');
  await imgDialog.getByRole('button', { name: 'Save' }).click();
  await expect(imgDialog).toBeHidden();
  await editorFrame(page).locator('img').first().click();
  await toolbar(page, 'Align center');
  await expect(editorFrame(page).locator('img.align-center')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');

  // YouTube embed through the media dialog.
  await toolbar(page, 'Insert/edit media');
  const mediaDialog = page.locator('.tox-dialog');
  await mediaDialog.getByLabel('Source').fill(`https://www.youtube.com/watch?v=${YT_ID}`);
  await mediaDialog.getByRole('button', { name: 'Save' }).click();
  await expect(mediaDialog).toBeHidden();

  await page.getByLabel('Excerpt').fill('An end-to-end test article about the editor.');

  // Sidebar: featured image, author, 2 categories, 2 tags, SEO.
  const featured = page.locator('.adm-card', { has: page.getByRole('heading', { name: 'Featured image' }) });
  await featured.getByRole('button', { name: 'Choose image' }).click();
  const picker2 = page.getByTestId('media-picker');
  await picker2.getByLabel('Search images').fill(`${run}-featured`);
  // Wait for the search to apply: pick the tile whose name matches, not whatever was first.
  await picker2.getByTestId('media-tile').filter({ hasText: `${run}-featured` }).first().click();
  await picker2.getByRole('button', { name: 'Use image' }).click();
  await expect(featured.getByText('Alt: E2E featured image')).toBeVisible();

  await page.getByLabel('Author').selectOption({ label: fx.author.name });
  for (const c of fx.categories) {
    await page.getByPlaceholder('Add a category').fill(c.name);
    await page.getByPlaceholder('Add a category').press('Enter');
  }
  for (const t of fx.tags) {
    await page.getByPlaceholder('Add tags (Enter or comma)').fill(t.name);
    await page.getByPlaceholder('Add tags (Enter or comma)').press('Enter');
  }
  await expect(page.getByRole('list', { name: 'Selected categories' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('list', { name: 'Selected tags' }).getByRole('listitem')).toHaveCount(2);

  await page.getByLabel('SEO title').fill(`E2E SEO title for the full post ${run}`);
  await page.getByLabel('SEO description').fill('A search snippet written for the end-to-end test of the Al Novelle blog editor, long enough to land inside the recommended range ok.');
  await expect(page.getByTestId('seo-snippet')).toContainText(`E2E SEO title for the full post ${run}`);

  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.waitForURL(/\/admin\/blog\/[0-9a-f-]{36}/);
  postId = page.url().match(/blog\/([0-9a-f-]{36})/)![1];
  await expect(page.getByText('Post created.')).toBeVisible();

  const saved = (await (await api.get(`/api/admin/posts/${postId}`)).json()).post;
  expect(saved.status).toBe('draft');
  expect(saved.author_id).toBe(fx.author.id);
  expect([...saved.category_ids].sort()).toEqual(fx.categories.map((c) => c.id).sort());
  expect([...saved.tag_ids].sort()).toEqual(fx.tags.map((t) => t.id).sort());
  expect(saved.featured_image_url).toBe(fx.featured.url);
  await page.close();
});

test('a draft is 404 in public; staff preview shows it labelled and noindex', async ({ playwright, baseURL }) => {
  const anon = await playwright.request.newContext({ baseURL });
  expect(await publicStatus(anon, `/blog/${SLUG}`)).toBe(404);
  await anon.dispose();

  const page = await ctx.newPage();
  await page.goto(`/api/admin/preview?type=post&id=${postId}`);
  await expect(page).toHaveURL(new RegExp(`/blog/${SLUG}$`));
  await expect(page.getByTestId('preview-banner')).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.locator('article h2')).toHaveText('Section heading two');
  await page.goto(`/api/admin/preview/exit?slug=${SLUG}`);
  await page.close();
});

test('publishing puts it on /blog, the home preview and a full detail page', async ({ playwright, baseURL }) => {
  const page = await ctx.newPage();
  await page.goto(`/admin/blog/${postId}`);
  await page.getByRole('button', { name: 'Publish now' }).click();
  await expect(page.getByText('Published. The article is live.')).toBeVisible();
  await page.close();

  const anon = await playwright.request.newContext({ baseURL });
  const list = await anon.get('/blog');
  expect(list.status()).toBe(200);
  expect(await list.text()).toContain(TITLE);
  expect(await (await anon.get('/')).text()).toContain(TITLE);
  await anon.dispose();

  const visitor = await (await page.context().browser()!.newContext({ baseURL })).newPage();
  const res = await visitor.goto(`/blog/${SLUG}`);
  expect(res?.status()).toBe(200);
  const article = visitor.locator('article.article-body');
  await expect(article.locator('h2')).toHaveText('Section heading two');
  await expect(article.locator('h3')).toHaveText('Sub heading three');
  await expect(article.locator('strong')).toHaveText('bold words');
  await expect(article.locator('ul li')).toHaveCount(2);
  await expect(article.locator('blockquote')).toContainText('A quoted line.');
  const partner = article.locator('a[href="https://example.com/partner"]');
  await expect(partner).toHaveAttribute('target', '_blank');
  await expect(partner).toHaveAttribute('rel', /\bnofollow\b/);
  await expect(partner).toHaveAttribute('rel', /\bnoopener\b/);
  await expect(article.locator('a[href="https://example.com/sponsor"]')).toHaveAttribute('rel', /\bsponsored\b/);
  await expect(article.locator(`img.align-center[alt="E2E inline image"][src="${fx.inline.url}"]`)).toHaveCount(1);
  await expect(article.locator(`.video-embed iframe[src^="https://www.youtube-nocookie.com/embed/${YT_ID}"]`)).toHaveCount(1);
  await expect(visitor.getByRole('list', { name: 'Tags' }).getByRole('listitem')).toHaveCount(2);
  await expect(visitor.getByText(fx.author.name).first()).toBeVisible();
  await expect(visitor).toHaveTitle(`E2E SEO title for the full post ${run} | Al Novelle`);
  await expect(visitor.locator('meta[name="description"]')).toHaveAttribute('content', /^A search snippet written for the end-to-end test/);
  await expect(visitor.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`/blog/${SLUG}$`));
  await expect(visitor.locator('meta[property="og:image"]').first()).toHaveAttribute('content', fx.featured.url);
  await visitor.context().close();
});

test('changing the slug of a live post permanently redirects the old URL', async ({ playwright, baseURL }) => {
  const page = await ctx.newPage();
  await page.goto(`/admin/blog/${postId}`);
  await page.getByLabel('Slug', { exact: true }).fill(`${SLUG}-renamed`);
  await expect(page.getByText('permanent (308) redirect')).toBeVisible();
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await page.close();

  const anon = await playwright.request.newContext({ baseURL });
  const old = await anon.get(`/blog/${SLUG}`, { maxRedirects: 0 });
  // permanentRedirect() answers 308 Permanent Redirect, the method-preserving 301 (DECISIONS #56).
  expect(old.status()).toBe(308);
  expect(old.headers()['location']).toMatch(new RegExp(`/blog/${SLUG}-renamed$`));
  expect(await publicStatus(anon, `/blog/${SLUG}-renamed`)).toBe(200);
  await anon.dispose();
});

test('unpublish makes it 404; delete removes it everywhere', async ({ playwright, baseURL }) => {
  const page = await ctx.newPage();
  await page.goto(`/admin/blog/${postId}`);
  await page.getByRole('button', { name: 'Unpublish' }).click();
  await expect(page.getByText('Unpublished. The article is no longer public.')).toBeVisible();

  const anon = await playwright.request.newContext({ baseURL });
  expect(await publicStatus(anon, `/blog/${SLUG}-renamed`)).toBe(404);
  expect(await (await anon.get('/blog')).text()).not.toContain(TITLE);

  await page.goto('/admin/blog');
  const row = page.getByRole('row', { name: new RegExp(TITLE) });
  await row.getByRole('button', { name: /Delete/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete post' }).click();
  await expect(page.getByRole('row', { name: new RegExp(TITLE) })).toHaveCount(0);
  expect((await api.get(`/api/admin/posts/${postId}`)).status()).toBe(404);
  expect(await publicStatus(anon, `/blog/${SLUG}`)).toBe(404);
  expect(await publicStatus(anon, `/blog/${SLUG}-renamed`)).toBe(404);
  await anon.dispose();
  await page.close();
});

test('a scheduled post goes live by itself after its time, with no redeploy', async ({ playwright, baseURL }) => {
  test.setTimeout(360_000);
  const slug = `e2e-${run}-scheduled`;
  const at = new Date(Date.now() + 90_000);
  const res = await api.post('/api/admin/posts', { data: { post: postPayload(slug, { status: 'published', published_at: at.toISOString() }) } });
  expect(res.status()).toBe(201);
  const { post } = await res.json();

  const anon = await playwright.request.newContext({ baseURL });
  expect(await publicStatus(anon, `/blog/${slug}`)).toBe(404);
  expect(await (await anon.get('/blog')).text()).not.toContain(`E2E ${slug}`);

  // Live within the ISR window (60 s) after the publish time.
  await expect
    .poll(async () => (Date.now() < at.getTime() ? 'early' : publicStatus(anon, `/blog/${slug}`)), { timeout: 300_000, intervals: [10_000] })
    .toBe(200);
  await expect.poll(async () => (await anon.get('/blog')).text(), { timeout: 90_000, intervals: [10_000] }).toContain(`E2E ${slug}`);
  await anon.dispose();
  expect((await api.delete(`/api/admin/posts/${post.id}`)).status()).toBe(204);
});

test('XSS never reaches public HTML (sanitised on save and again on render)', async ({ playwright, baseURL }) => {
  const evil =
    '<p>Safe text</p><script>window.__xss=1</script><img src="/uploads/blog-placeholder.svg" alt="x" onerror="window.__xss=2">' +
    '<a href="javascript:window.__xss=3">click</a><iframe src="https://evil.example/embed"></iframe>' +
    '<p style="background:url(javascript:alert(1))" onclick="window.__xss=4">styled</p>';

  // Through the API (sanitised on save).
  const viaApi = `e2e-${run}-xss-api`;
  const res = await api.post('/api/admin/posts', { data: { post: postPayload(viaApi, { content_html: evil, status: 'published' }) } });
  expect(res.status()).toBe(201);

  // Written straight to the database, bypassing the API (must still be sanitised on render).
  const viaDb = `e2e-${run}-xss-db`;
  const { error } = await serviceClient()
    .from('posts')
    .insert({ title: `E2E ${viaDb}`, slug: viaDb, content_html: evil, status: 'published', published_at: new Date(Date.now() - 60_000).toISOString() });
  expect(error).toBeNull();

  const anon = await playwright.request.newContext({ baseURL });
  for (const slug of [viaApi, viaDb]) {
    await expect.poll(() => publicStatus(anon, `/blog/${slug}`), { timeout: 90_000, intervals: [5_000] }).toBe(200);
    const html = await (await anon.get(`/blog/${slug}`)).text();
    const open = html.indexOf('<article');
    const article = html.slice(html.indexOf('>', open) + 1, html.indexOf('</article>')); // inner HTML only
    expect(article).toContain('Safe text');
    expect(article).not.toMatch(/<script/i);
    expect(article).not.toMatch(/onerror|onclick/i);
    expect(article).not.toMatch(/javascript:/i);
    expect(article).not.toContain('evil.example');
    expect(article).not.toMatch(/style=/i);
  }
  await anon.dispose();

  const visitor = await (await ctx.browser()!.newContext({ baseURL })).newPage();
  await visitor.goto(`/blog/${viaDb}`);
  expect(await visitor.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  await visitor.context().close();
});

test('a concurrent edit shows the conflict dialog; overwrite saves', async () => {
  const slug = `e2e-${run}-conflict`;
  const created = (await (await api.post('/api/admin/posts', { data: { post: postPayload(slug) } })).json()).post;
  const page = await ctx.newPage();
  await page.goto(`/admin/blog/${created.id}`);
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(`E2E ${slug}`);

  // Someone else saves first.
  const other = await api.put(`/api/admin/posts/${created.id}`, {
    data: { post: postPayload(slug, { title: 'E2E saved elsewhere' }), expected_updated_at: created.updated_at },
  });
  expect(other.status()).toBe(200);

  await page.getByLabel('Title', { exact: true }).fill('E2E my version');
  await page.getByRole('button', { name: 'Save draft' }).click();
  const dialog = page.getByTestId('conflict-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('updated by someone else');
  await dialog.getByRole('button', { name: 'Overwrite' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Draft saved.')).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(async () => (await (await api.get(`/api/admin/posts/${created.id}`)).json()).post.title, { timeout: 20_000 })
    .toBe('E2E my version');
  await page.close();
});

test('unsaved changes warn before leaving the editor', async () => {
  const slug = `e2e-${run}-unsaved`;
  const created = (await (await api.post('/api/admin/posts', { data: { post: postPayload(slug) } })).json()).post;
  const page = await ctx.newPage();
  await page.goto(`/admin/blog/${created.id}`);
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(`E2E ${slug}`);
  await page.getByLabel('Title', { exact: true }).fill('E2E not saved yet');

  // In-app navigation: confirm() appears; dismissing keeps the page.
  const messages: string[] = [];
  page.once('dialog', async (d) => {
    messages.push(d.message());
    await d.dismiss();
  });
  await page.getByRole('navigation').getByRole('link', { name: 'Media' }).click();
  await expect.poll(() => messages.length).toBe(1);
  expect(messages[0]).toContain('unsaved changes');
  await expect(page).toHaveURL(new RegExp(`/admin/blog/${created.id}`));

  // Closing or reloading the tab: beforeunload.
  const unload = new Promise<string>((resolve) => page.once('dialog', async (d) => {
    resolve(d.type());
    await d.dismiss();
  }));
  await page.close({ runBeforeUnload: true });
  expect(await unload).toBe('beforeunload');
});

// ---------------------------------------------------------------------------------------------
// QA fixes
// ---------------------------------------------------------------------------------------------

test('text typed during the first save is kept, and saved by the next save', async () => {
  test.setTimeout(120_000);
  const slug = `e2e-${run}-typed`;
  const page = await ctx.newPage();
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  let posts = 0;
  await page.route('**/api/admin/posts', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    posts += 1;
    await held;
    await route.continue();
  });
  await page.goto('/admin/blog/new');
  await expect(page.getByRole('heading', { level: 1, name: 'New post' })).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill('E2E typed during save');
  await page.getByLabel('Slug', { exact: true }).fill(slug);
  const body = editorFrame(page).locator('body');
  await body.click();
  await page.keyboard.type('Before the save.');
  await page.evaluate(() => ((window as unknown as { __mounted: boolean }).__mounted = true));

  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect.poll(() => posts).toBe(1);
  await body.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' During the save.');
  await expect(body).toContainText('During the save.');
  await page.getByLabel('Excerpt').fill('Excerpt typed during the save.');
  release();

  await page.waitForURL(/\/admin\/blog\/[0-9a-f-]{36}$/);
  const id = page.url().match(/([0-9a-f-]{36})$/)![1];
  await expect(page.getByText('Post created.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit post' })).toBeVisible();
  await page.waitForTimeout(2_000); // a late remount would wipe the text here
  await expect(body).toContainText('Before the save. During the save.');
  await expect(page.getByLabel('Excerpt')).toHaveValue('Excerpt typed during the save.');
  await expect(page.getByText('Unsaved changes', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __mounted?: boolean }).__mounted)).toBe(true);

  await page.getByRole('button', { name: 'Save draft' }).click(); // no conflict: updated_at is in sync
  await expect(page.getByText('Draft saved.')).toBeVisible();
  await page.reload();
  await expect(editorFrame(page).locator('body')).toContainText('Before the save. During the save.');
  await expect(page.getByLabel('Excerpt')).toHaveValue('Excerpt typed during the save.');
  expect((await (await api.get(`/api/admin/posts/${id}`)).json()).post.content_html).toContain('During the save.');
  await page.close();
});

test('Back to a post created in this tab opens that post, not an empty form', async () => {
  const slug = `e2e-${run}-back`;
  const page = await ctx.newPage();
  await page.goto('/admin/blog');
  await page.goto('/admin/blog/new');
  await page.getByLabel('Title', { exact: true }).fill('E2E back');
  await page.getByLabel('Slug', { exact: true }).fill(slug);
  await editorFrame(page).locator('body').click();
  await page.keyboard.type('Body.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.waitForURL(/\/admin\/blog\/[0-9a-f-]{36}$/);
  await expect(page.getByText('Post created.')).toBeVisible();
  await page.getByRole('link', { name: '← All posts' }).click();
  await page.waitForURL(/\/admin\/blog$/);
  await page.goBack();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('E2E back');
  await page.close();
});

test('publish date: kept on drafts, backdated, scheduled, and now when blank (Dubai in, UTC stored)', async ({ playwright, baseURL }) => {
  test.setTimeout(180_000);
  const anon = await playwright.request.newContext({ baseURL });
  const page = await ctx.newPage();
  const date = page.getByLabel('Publish date and time');
  const stored = async (id: string) => (await (await api.get(`/api/admin/posts/${id}`)).json()).post as { status: string; published_at: string | null };
  const open = async (name: string) => {
    const { post } = await (await api.post('/api/admin/posts', { data: { post: postPayload(`e2e-${run}-${name}`) } })).json();
    await page.goto(`/admin/blog/${post.id}`);
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue(`E2E e2e-${run}-${name}`);
    return post.id as string;
  };

  // Past date: survives Save draft and reload, still a Draft; Publish now keeps it.
  const back = await open('backdated');
  await date.fill('2026-01-15T09:30');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved.')).toBeVisible();
  await page.reload();
  await expect(date).toHaveValue('2026-01-15T09:30');
  await expect(page.locator('.adm-status-line')).toContainText('Draft');
  expect(await stored(back)).toMatchObject({ status: 'draft', published_at: '2026-01-15T05:30:00+00:00' });
  await page.getByRole('button', { name: 'Publish now' }).click();
  await expect(page.getByText('Published. The article is live.')).toBeVisible();
  expect(await stored(back)).toMatchObject({ status: 'published', published_at: '2026-01-15T05:30:00+00:00' });
  const html = await (await anon.get(`/blog/e2e-${run}-backdated`)).text();
  expect(html).toContain('"datePublished":"2026-01-15T05:30:00+00:00"');
  await page.getByRole('button', { name: 'Unpublish' }).click();
  await expect(page.locator('.adm-status-line')).toContainText('Unpublished');

  // Future date: survives as a draft, then schedules.
  const future = await open('future');
  await date.fill('2031-03-01T18:00');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved.')).toBeVisible();
  await page.reload();
  await expect(date).toHaveValue('2031-03-01T18:00');
  await page.getByRole('button', { name: 'Schedule' }).click();
  await expect(page.locator('.adm-status-line')).toContainText('Scheduled');
  expect(await stored(future)).toMatchObject({ status: 'published', published_at: '2031-03-01T14:00:00+00:00' });
  expect(await publicStatus(anon, `/blog/e2e-${run}-future`)).toBe(404);

  // Blank: publishing means now.
  const blank = await open('blank');
  await expect(date).toHaveValue('');
  await page.getByRole('button', { name: 'Publish now' }).click();
  await expect(page.getByText('Published. The article is live.')).toBeVisible();
  expect(Math.abs(Date.now() - Date.parse((await stored(blank)).published_at!))).toBeLessThan(60_000);
  await anon.dispose();
  await page.close();
});

test('one H1, image alignment, SEO edits and the social share image on the public page', async ({ baseURL }) => {
  test.setTimeout(180_000);
  const slug = `e2e-${run}-qa`;
  const img = (n: string) => `<p><img src="${fx.inline.url}" alt="E2E ${n}"></p>`;
  const { post } = await (
    await api.post('/api/admin/posts', {
      data: {
        post: postPayload(slug, {
          content_html: `<h1>Body heading one</h1>${img('left')}${img('right')}<p>Text.</p>`,
          status: 'published',
          featured_image_url: fx.featured.url,
          featured_image_alt: 'E2E featured image',
        }),
      },
    })
  ).json();
  const visitor = await (await ctx.browser()!.newContext({ baseURL })).newPage();
  const head = async () => {
    await visitor.goto(`/blog/${slug}`);
    return visitor.evaluate(() => ({
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.getAttribute('content'),
      image: document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      alt: document.querySelector('meta[property="og:image:alt"]')?.getAttribute('content'),
    }));
  };

  // Single H1 (the title); the body's Heading 1 shows as H2. Short titles get no ellipsis.
  expect((await head()).image).toBe(fx.featured.url);
  await expect(visitor.locator('h1')).toHaveText([`E2E ${slug}`]);
  await expect(visitor.locator('article h2')).toHaveText('Body heading one');
  await expect(visitor.getByText(`E2E ${slug}...`)).toHaveCount(0);

  // Alignment, SEO and the social image, all through the editor.
  const page = await ctx.newPage();
  await page.goto(`/admin/blog/${post.id}`);
  await expect(page.getByText('The title is already this page’s Heading 1.')).toBeVisible();
  await expect(editorFrame(page).locator('h1')).toHaveText('Body heading one'); // still Heading 1 for the author
  for (const side of ['left', 'right']) {
    await editorFrame(page).locator(`img[alt="E2E ${side}"]`).click();
    await toolbar(page, `Align ${side}`);
    await expect(editorFrame(page).locator(`img.align-${side}[alt="E2E ${side}"]`)).toHaveCount(1);
  }
  await page.getByLabel('SEO title').fill(`E2E edited title ${run}`);
  await page.getByLabel('SEO description').fill(`E2E edited description ${run}`);
  const social = page.getByTestId('social-image');
  await social.getByRole('button', { name: 'Choose image' }).click();
  const picker = page.getByTestId('media-picker');
  await picker.getByLabel('Search images').fill(`${run}-inline`);
  // Wait for the search to apply: pick the tile whose name matches, not whatever was first.
  await picker.getByTestId('media-tile').filter({ hasText: `${run}-inline` }).first().click();
  await picker.getByLabel('Alt text').fill('');
  await picker.getByRole('button', { name: 'Use image' }).click();
  await expect(picker.getByText('Add alt text before using this image.')).toBeVisible(); // alt required
  await picker.getByLabel('Alt text').fill('E2E social image');
  await picker.getByRole('button', { name: 'Use image' }).click();
  await expect(social.getByText('Alt: E2E social image')).toBeVisible();
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();

  expect(await head()).toEqual({ title: `E2E edited title ${run} | Al Novelle`, description: `E2E edited description ${run}`, image: fx.inline.url, alt: 'E2E social image' });
  await expect(visitor.locator('article img.align-left[alt="E2E left"]')).toHaveCSS('float', 'left');
  await expect(visitor.locator('article img.align-right[alt="E2E right"]')).toHaveCSS('float', 'right');

  // Fallbacks: no social image → featured; no featured either → the site default.
  await page.reload();
  await social.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  expect(await head()).toMatchObject({ image: fx.featured.url, alt: 'E2E featured image' });
  await page.reload();
  await page.locator('.adm-card', { has: page.getByRole('heading', { name: 'Featured image' }) }).getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  expect((await head()).image).toMatch(/^https?:\/\/.+\/og\/default\.png$/);
  await visitor.context().close();
  await page.close();
});

test('an inline image without alt text cannot be saved', async () => {
  const slug = `e2e-${run}-no-alt`;
  const bad = await api.post('/api/admin/posts', { data: { post: postPayload(slug, { content_html: `<p><img src="${fx.inline.url}" alt=""></p>` }) } });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).fieldErrors.content_html).toContain('needs alt text');

  const { data, error } = await serviceClient().from('posts').insert({ title: 'E2E no alt', slug, content_html: `<p>x<img src="${fx.inline.url}" alt=""></p>` }).select('id').single();
  expect(error).toBeNull();
  const page = await ctx.newPage();
  await page.goto(`/admin/blog/${data!.id}`);
  await expect(editorFrame(page).locator('img')).toHaveCount(1);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.locator('p.adm-error-text', { hasText: 'Every image needs alt text' })).toBeVisible();
  await page.close();
});
