/**
 * Course CMS end to end (C-01..C-13, S-07), against the configured Supabase project with throwaway
 * accounts. A content editor builds a full course in the real editor (TinyMCE, repeaters with
 * keyboard reorder and undo, inline trainer, batches, FAQs, SEO), previews the draft, meets the
 * 16-course limit message, reorders test drafts, and deletes. Public pages are checked on a real
 * published course read-only. The publish lifecycle (publish in position, cap message, slug rename
 * 308, unpublish everywhere, delete) always runs: when all 16 slots are taken it swaps out ONE real
 * course (the last published) for the duration of that test and restores it exactly afterwards,
 * in a finally block and again in global teardown (DECISIONS #79).
 */
import { expect, test, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { missingServiceRole, readState, serviceClient, type E2EState } from './support/e2e-users';
import { E2E_FILE_PREFIX, cleanupBlogFixtures, runId, samplePng, staffContext } from './support/blog';
import { expectNoCspViolations } from './support/csp';
import {
  MAX_PUBLISHED,
  cleanupCourseFixtures,
  coursePayload,
  publishedCount,
  readSwap,
  realPublishedCourse,
  restoreSwappedCourse,
  unpublishSwapCourse,
} from './support/courses';

const missing = missingServiceRole();
test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 20_000 });

function users(): E2EState {
  const state = readState();
  if (!state) throw new Error('e2e users were not created by global setup');
  return state;
}

const run = runId();
const SLUG = `e2e-${run}-full-course`;
const TITLE = `E2E full course ${run}`;
const TRAINER_SLUG = `e2e-${run}-trainer`;

let ctx: BrowserContext;
let api: APIRequestContext;
let courseId = '';
let hero: { id: string; url: string };
let socialImage: { id: string; url: string };

async function publicStatus(request: APIRequestContext, path: string): Promise<number> {
  return (await request.get(path, { maxRedirects: 0, headers: { 'Cache-Control': 'no-cache' } })).status();
}

function section(page: Page, id: string) {
  return page.locator(`section[data-section="${id}"]`);
}

/** dnd-kit keyboard drag: lift with Space, one arrow step, drop. It attaches its key listeners a tick after lifting. */
async function keyboardMove(page: Page, handle: ReturnType<Page['locator']>, key: 'ArrowUp' | 'ArrowDown') {
  await handle.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press(key);
  await page.waitForTimeout(150);
  await page.keyboard.press('Space');
}

/** The light TinyMCE editor of an expanded repeater item. */
function itemEditor(item: ReturnType<Page['locator']>) {
  return item.frameLocator('.tox-edit-area iframe').locator('body');
}

test.beforeAll(async ({ browser, baseURL }) => {
  test.skip(Boolean(missing), missing ?? '');
  await cleanupCourseFixtures(run);
  ctx = await staffContext(browser, users().courseEditor, baseURL);
  api = ctx.request;
  const upload = async (label: string, alt: string) => {
    const res = await api.post('/api/admin/media', {
      multipart: { file: { name: `${E2E_FILE_PREFIX}-${run}-${label}.png`, mimeType: 'image/png', buffer: await samplePng(1200, 630) }, alt },
    });
    expect(res.status()).toBe(201);
    return (await res.json()) as { id: string; url: string };
  };
  hero = await upload('hero', 'E2E course hero');
  socialImage = await upload('social', 'E2E course social');
});

test.afterAll(async () => {
  await ctx?.close();
  if (!missing) {
    await cleanupCourseFixtures(run); // courses first: they reference the media
    await cleanupBlogFixtures(run);
  }
  expectNoCspViolations();
});

test('a content editor builds a full course and saves a draft', async () => {
  test.setTimeout(240_000);
  const page = await ctx.newPage();
  await page.goto('/admin/courses/new');

  // Basics
  await page.getByLabel('Title', { exact: true }).fill(TITLE);
  await expect(page.getByLabel('Slug', { exact: true })).not.toHaveValue('');
  await page.getByLabel('Slug', { exact: true }).fill(SLUG);
  await expect(page.getByText('available')).toBeVisible();
  await page.getByLabel('Arabic title').fill('دورة الاختبار');
  await page.getByLabel('Tagline').fill('An end-to-end test course built in the editor.');
  await page.getByLabel('Category').selectOption({ index: 1 });
  await page.getByLabel('Pill label').fill('E2E');
  await page.getByLabel('Badge').fill('Test');

  // Hero image from the media library
  const heroSection = section(page, 'hero');
  await heroSection.getByRole('button', { name: 'Choose image' }).click();
  const picker = page.getByTestId('media-picker');
  await picker.getByLabel('Search images').fill(`${run}-hero`);
  // Wait for the search to apply: pick the tile whose name matches, not whatever was first.
  await picker.getByTestId('media-tile').filter({ hasText: `${run}-hero` }).first().click();
  await picker.getByRole('button', { name: 'Use image' }).click();
  await expect(heroSection.getByText('Alt: E2E course hero')).toBeVisible();

  // Key details
  await page.getByLabel('Duration').fill('3 days');
  await page.getByLabel('Certification').fill('Al Novelle certificate');
  await page.getByLabel('Fees').fill('AED 1,200');
  await page.getByLabel('Eligibility').fill('Beauty therapists');

  // Overview (full TinyMCE)
  const overview = section(page, 'overview').frameLocator('.tox-edit-area iframe').locator('body');
  await expect(overview).toBeVisible();
  await overview.click();
  await page.keyboard.type('Overview paragraph for the e2e course.');

  // Curriculum: two modules, keyboard reorder, remove + undo
  const curriculum = section(page, 'curriculum');
  for (const [title, text] of [
    ['Module Alpha', 'Alpha description.'],
    ['Module Beta', 'Beta description.'],
  ]) {
    await curriculum.getByRole('button', { name: /Add module/ }).click();
    const item = curriculum.locator('.adm-repeater-item').last();
    await item.getByLabel('Module title').fill(title);
    const body = itemEditor(item);
    await expect(body).toBeVisible();
    await body.click();
    await page.keyboard.type(text);
  }
  const titles = () => curriculum.locator('.adm-repeater-title > span:nth-of-type(2)').allInnerTexts();
  expect(await titles()).toEqual(['Module Alpha', 'Module Beta']);
  await curriculum.getByRole('button', { name: 'Collapse all' }).click();
  await keyboardMove(page, curriculum.getByRole('button', { name: /^Reorder module 2/ }), 'ArrowUp');
  await expect.poll(titles).toEqual(['Module Beta', 'Module Alpha']);
  await curriculum.getByRole('button', { name: 'Move module 1 down' }).click();
  await expect.poll(titles).toEqual(['Module Alpha', 'Module Beta']);
  await curriculum.getByRole('button', { name: 'Remove module 1' }).click();
  await expect.poll(titles).toEqual(['Module Beta']);
  await page.locator('.adm-toast', { hasText: 'Module removed.' }).getByRole('button', { name: 'Undo' }).click();
  await expect.poll(titles).toEqual(['Module Alpha', 'Module Beta']);

  // Batches: an upcoming one and a finished one (flagged "Past")
  const batches = section(page, 'batches');
  const addBatch = async (label: string, start: string, end: string) => {
    await batches.getByRole('button', { name: /Add batch/ }).click();
    const item = batches.locator('.adm-repeater-item').last();
    await item.getByLabel('Label', { exact: true }).fill(label);
    await item.getByLabel('Start date').fill(start);
    if (end) await item.getByLabel('End date (optional)').fill(end);
    return item;
  };
  await addBatch('Upcoming intake', '2030-09-01', '2030-09-03');
  const past = await addBatch('Finished intake', '2020-01-05', '');
  await expect(past.getByTestId('batch-past')).toBeVisible();

  // Trainer created inline
  const trainers = section(page, 'trainers');
  await trainers.getByRole('button', { name: 'New trainer' }).click();
  const inline = page.getByTestId('inline-trainer');
  await inline.getByLabel('Name', { exact: true }).fill(`E2E Trainer ${run}`);
  await inline.getByLabel('Slug', { exact: true }).fill(TRAINER_SLUG);
  await inline.getByLabel('Title / credentials').fill('CIBTAC educator');
  await inline.getByRole('button', { name: 'Add trainer' }).click();
  await expect(inline).toBeHidden();
  await expect(trainers.getByText(`E2E Trainer ${run}`)).toBeVisible();

  // FAQ
  const faqs = section(page, 'faqs');
  await faqs.getByRole('button', { name: /Add question/ }).click();
  const faq = faqs.locator('.adm-repeater-item').last();
  await faq.getByLabel('Question', { exact: true }).fill('Who is this e2e course for?');
  const answer = itemEditor(faq);
  await expect(answer).toBeVisible();
  await answer.click();
  await page.keyboard.type('Anyone running the test suite.');

  // SEO
  await page.getByLabel('SEO title').fill(`E2E course SEO ${run}`);
  await expect(page.getByTestId('seo-snippet')).toContainText(`E2E course SEO ${run}`);
  await expect(page.getByTestId('seo-snippet')).toContainText(`courses › ${SLUG}`);

  // Save with the keyboard shortcut
  await page.keyboard.press('ControlOrMeta+s');
  await page.waitForURL(/\/admin\/courses\/[0-9a-f-]{36}/);
  courseId = page.url().match(/courses\/([0-9a-f-]{36})/)![1];
  await expect(page.getByText('Course created as a draft.')).toBeVisible();

  const saved = (await (await api.get(`/api/admin/courses/${courseId}`)).json()).course;
  expect(saved).toMatchObject({ status: 'draft', slug: SLUG, title: TITLE, hero_image_url: hero.url, hero_image_alt: 'E2E course hero', fees: 'AED 1,200' });
  expect(saved.modules.map((m: { title: string }) => m.title)).toEqual(['Module Alpha', 'Module Beta']);
  expect(saved.modules[0].description_html).toContain('Alpha description.');
  expect(saved.batches.map((b: { label: string }) => b.label)).toEqual(['Upcoming intake', 'Finished intake']);
  expect(saved.faqs[0].answer_html).toContain('Anyone running the test suite.');
  expect(saved.trainer_ids).toHaveLength(1);
  expect(saved.overview_html).toContain('Overview paragraph');
  expect(saved.seo_title).toBe(`E2E course SEO ${run}`);
  await page.close();
});

test('text typed during the first save of a course is kept, and saved by the next save', async () => {
  test.setTimeout(120_000);
  const page = await ctx.newPage();
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  let posts = 0;
  await page.route('**/api/admin/courses', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    posts += 1;
    await held;
    await route.continue();
  });
  await page.goto('/admin/courses/new');
  await page.getByLabel('Title', { exact: true }).fill('E2E typed course');
  await page.getByLabel('Slug', { exact: true }).fill(`e2e-${run}-typed`);
  const overview = section(page, 'overview').frameLocator('.tox-edit-area iframe').locator('body');
  await overview.click();
  await page.keyboard.type('Before the save.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect.poll(() => posts).toBe(1);
  await overview.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' During the save.');
  await expect(overview).toContainText('During the save.');
  await page.getByLabel('Tagline').fill('Tagline typed during the save.');
  release();

  await page.waitForURL(/\/admin\/courses\/[0-9a-f-]{36}$/);
  const id = page.url().match(/([0-9a-f-]{36})$/)![1];
  await expect(page.getByText('Course created as a draft.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit course' })).toBeVisible();
  await page.waitForTimeout(2_000); // a late remount would wipe the text here
  await expect(overview).toContainText('Before the save. During the save.');
  await expect(page.getByLabel('Tagline')).toHaveValue('Tagline typed during the save.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved.')).toBeVisible();
  await page.reload();
  await expect(overview).toContainText('Before the save. During the save.');
  await expect(page.getByLabel('Tagline')).toHaveValue('Tagline typed during the save.');
  expect((await api.delete(`/api/admin/courses/${id}`)).status()).toBe(204);
  await page.close();
});

test('a course with only a title shows no empty sections and never "N/A" (C-03)', async () => {
  const slug = `e2e-${run}-empty`;
  const { course } = await (await api.post('/api/admin/courses', { data: { course: coursePayload(slug) } })).json();
  const page = await ctx.newPage();
  await page.goto(`/api/admin/preview?type=course&id=${course.id}`);
  await expect(page.getByTestId('preview-banner')).toBeVisible();
  for (const id of ['course-details', 'course-curriculum', 'course-faqs']) await expect(page.getByTestId(id), id).toHaveCount(0);
  await expect(page.getByTestId('course-batches')).toContainText('Contact us for the next intake'); // by design, never blank
  const main = page.locator('main.course-page');
  for (const label of ['Duration', 'Eligibility', 'Fees']) await expect(main.getByText(label, { exact: true }), label).toHaveCount(0);
  expect(await main.innerText()).not.toMatch(/\bN\/A\b|\bnull\b|\bundefined\b|\bTBC\b/i);
  await page.goto(`/api/admin/preview/exit?type=course&slug=${slug}`);
  expect((await api.delete(`/api/admin/courses/${course.id}`)).status()).toBe(204);
  await page.close();
});

test('validation errors are shown on the field and the section nav', async () => {
  const page = await ctx.newPage();
  await page.goto(`/admin/courses/${courseId}`);
  const batches = section(page, 'batches');
  const item = batches.locator('.adm-repeater-item').first();
  await item.getByLabel('End date (optional)').fill('2030-08-01'); // before its start
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(item.getByText('End date must be on or after the start date')).toBeVisible();
  await expect(page.locator('.adm-section-nav a.adm-section-nav--error')).toHaveText(/Batches/);
  // Leaving with unsaved changes asks first (beforeunload).
  const asked = page.waitForEvent('dialog').then(async (d) => {
    const type = d.type();
    await d.accept();
    return type;
  });
  await page.close({ runBeforeUnload: true });
  expect(await asked).toBe('beforeunload');
  const clean = await ctx.newPage();
  await clean.goto('/admin/courses');
  await clean.evaluate((id) => window.localStorage.removeItem(`novelle:course-backup:${id}`), courseId);
  await clean.close();
});

test('a concurrent save shows the conflict dialog', async () => {
  const a = await ctx.newPage();
  const b = await ctx.newPage();
  await a.goto(`/admin/courses/${courseId}`);
  await b.goto(`/admin/courses/${courseId}`);
  await a.getByLabel('Tagline').fill('Saved first in tab A.');
  await a.getByRole('button', { name: 'Save draft' }).click();
  await expect(a.getByText('Draft saved.')).toBeVisible();
  await b.getByLabel('Tagline').fill('Saved second in tab B.');
  await b.getByRole('button', { name: 'Save draft' }).click();
  await expect(b.getByTestId('conflict-dialog')).toBeVisible();
  await expect(b.getByTestId('conflict-dialog')).toContainText('This course was updated by someone else');
  await b.getByRole('button', { name: 'Keep editing' }).click();
  await a.close();
  await b.close();
});

test('a draft is 404 in public; staff preview renders it labelled and noindex', async ({ playwright, baseURL }) => {
  const anon = await playwright.request.newContext({ baseURL });
  expect(await publicStatus(anon, `/courses/${SLUG}`)).toBe(404);
  expect(await publicStatus(anon, `/api/admin/preview?type=course&id=${courseId}`)).toBe(401);
  await anon.dispose();

  const page = await ctx.newPage();
  await page.goto(`/api/admin/preview?type=course&id=${courseId}`);
  await expect(page).toHaveURL(new RegExp(`/courses/${SLUG}$`));
  await expect(page.getByTestId('preview-banner')).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  // No course-level markup on a preview (the sitewide organisation graph is on every page since P5).
  await expect(page.locator('script[type="application/ld+json"]:not([data-testid="site-jsonld"])')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
  // Curriculum accordion: numbered, first item open.
  const curriculum = page.getByTestId('course-curriculum');
  const buttons = curriculum.getByRole('button');
  await expect(buttons.first()).toHaveAttribute('aria-expanded', 'true');
  await expect(buttons.nth(1)).toHaveAttribute('aria-expanded', 'false');
  await expect(curriculum).toContainText('01');
  await buttons.nth(1).click();
  await expect(buttons.nth(1)).toHaveAttribute('aria-expanded', 'true');
  // Only the upcoming batch is shown.
  await expect(page.getByTestId('course-batches')).toContainText('Upcoming intake');
  await expect(page.getByTestId('course-batches')).not.toContainText('Finished intake');
  await expect(page.getByTestId('course-details')).toContainText('AED 1,200');
  await expect(page.getByText(`E2E Trainer ${run}`)).toBeVisible();
  await expect(page.getByTestId('course-faqs')).toContainText('Who is this e2e course for?');
  await page.goto(`/api/admin/preview/exit?type=course&slug=${SLUG}`);
  await page.close();
});

test('publishing at the cap shows the plain limit message and changes nothing', async () => {
  const before = await publishedCount();
  test.skip(before < MAX_PUBLISHED, `only ${before} published: covered by the lifecycle test instead`);
  const page = await ctx.newPage();
  await page.goto(`/admin/courses/${courseId}`);
  await page.getByRole('button', { name: 'Publish' }).click();
  const msg = page.getByTestId('course-limit-message');
  await expect(msg).toHaveText('You already have 16 published courses, the maximum. Unpublish another course first, then publish this one.');
  await expect(page.getByRole('link', { name: 'Go to the course list' })).toHaveAttribute('href', '/admin/courses');
  expect(await publishedCount()).toBe(before);

  await page.goto('/admin/courses');
  const meter = page.getByTestId('course-meter');
  await expect(meter).toContainText('16 of 16 published');
  await expect(meter).toHaveClass(/adm-course-meter--full/);
  await expect(meter).toContainText('unpublish one first');
  await page.close();
});

test('course list: search, filter, keyboard and button reorder of test drafts, delete', async () => {
  const second = await api.post('/api/admin/courses', { data: { course: coursePayload(`e2e-${run}-second`) } });
  expect(second.status()).toBe(201);
  const page = await ctx.newPage();
  await page.goto('/admin/courses');
  const rows = page.getByTestId('course-row');

  await page.getByLabel('Search').fill(run);
  await expect(rows).toHaveCount(2);
  await expect(page.getByText('Clear the filters to change the order.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByLabel('Status').selectOption('published');
  await expect(rows).toHaveCount(await publishedCount());
  await page.getByRole('button', { name: 'Clear' }).click();

  // The two test drafts are the last two rows; only they move.
  const slugs = () => rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-slug')));
  const before = await slugs();
  expect(before.slice(-2)).toEqual([SLUG, `e2e-${run}-second`]);
  await keyboardMove(page, rows.last().getByRole('button', { name: /^Reorder/ }), 'ArrowUp');
  await expect(page.getByText('Order saved.').first()).toBeVisible();
  await expect.poll(slugs).toEqual([...before.slice(0, -2), `e2e-${run}-second`, SLUG]);

  await page.reload();
  expect((await slugs()).slice(-2)).toEqual([`e2e-${run}-second`, SLUG]);
  await page.getByRole('button', { name: `Move E2E e2e-${run}-second down` }).click();
  await expect.poll(slugs).toEqual(before);

  // Delete the second draft from the list.
  await rows.last().getByRole('button', { name: `Delete E2E e2e-${run}-second` }).click();
  await page.getByRole('button', { name: 'Delete course' }).click();
  await expect(page.getByText(`Deleted "E2E e2e-${run}-second".`)).toBeVisible();
  await expect(page.locator(`[data-slug="e2e-${run}-second"]`)).toHaveCount(0);
  await page.close();
});

test('trainer delete confirm lists the courses that use the trainer', async () => {
  const page = await ctx.newPage();
  await page.goto('/admin/trainers');
  await expect(page.getByRole('link', { name: 'Trainers', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: `Delete E2E Trainer ${run}` }).click();
  await expect(page.getByTestId('trainer-delete-courses')).toContainText(TITLE);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.close();
});

test('XSS in every course field never executes in the rendered page', async () => {
  const payload = coursePayload(`e2e-${run}-xss`, {
    title: `E2E XSS <img src=x onerror="window.__xss=1"> ${run}`,
    tagline: '<script>window.__xss=1</script>',
    overview_html: '<p>Safe</p><script>window.__xss=1</script><img src="/academy-images/x.png" alt="a" onerror="window.__xss=1"><a href="javascript:window.__xss=1">bad</a>',
    modules: [{ title: '<svg onload="window.__xss=1">', description_html: '<p onmouseover="window.__xss=1">m</p><iframe src="https://evil.example"></iframe>' }],
    faqs: [{ question: '"><script>window.__xss=1</script>', answer_html: '<p>a<img src="/academy-images/x.png" alt="a" onerror="window.__xss=1"></p>' }],
    batches: [{ label: '<b onclick="x">B</b>', start_date: '2030-01-01', schedule_note: '<script>window.__xss=1</script>' }],
  });
  const res = await api.post('/api/admin/courses', { data: { course: payload } });
  expect(res.status(), await res.text()).toBe(201);
  const { id } = (await res.json()).course;

  const page = await ctx.newPage();
  let dialog = false;
  page.on('dialog', (d) => {
    dialog = true;
    void d.dismiss();
  });
  await page.goto(`/api/admin/preview?type=course&id=${id}`);
  await expect(page.getByTestId('preview-banner')).toBeVisible();
  await page.getByTestId('course-curriculum').getByRole('button').first().hover();
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(dialog).toBe(false);
  const main = page.locator('main.course-page');
  await expect(main.locator('[onerror], [onload], [onmouseover], [onclick]')).toHaveCount(0);
  await expect(main.locator('a[href^="javascript:"]')).toHaveCount(0);
  await expect(main.locator('iframe[src*="evil.example"]')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('<img src=x'); // shown as text
  await page.goto(`/api/admin/preview/exit?type=course&slug=e2e-${run}-xss`);
  await page.close();
});

test.describe('public course page (real published course, read-only)', () => {
  test('template, JSON-LD, metadata and 404 for unknown slugs', async ({ page, request }) => {
    const real = await realPublishedCourse();
    await page.goto(`/courses/${real.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: real.title })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Courses');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`^https?://[^/]+/courses/${real.slug}$`));
    await expect(page.locator('meta[property="og:image"]').first()).toHaveAttribute('content', /.+/);
    const types = await page.locator('script[type="application/ld+json"]:not([data-testid="site-jsonld"])').evaluateAll((els) => els.map((e) => JSON.parse(e.textContent ?? '{}')['@type']));
    expect(types.slice(0, 2)).toEqual(['Course', 'BreadcrumbList']);
    expect(await publicStatus(request, `/courses/e2e-${run}-does-not-exist`)).toBe(404);
    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap).toContain(`/courses/${real.slug}</loc>`);
    expect(sitemap).not.toContain(SLUG);
  });

  test('/courses cards link to course pages; Enquire pre-selects the course', async ({ page }) => {
    const real = await realPublishedCourse();
    await page.goto('/courses');
    await expect(page.locator(`a[href="/courses/${real.slug}"]`).first()).toBeAttached();
    await expect(page.locator(`a[href="/courses/${SLUG}"]`)).toHaveCount(0); // drafts never listed
    await page.goto(`/courses/${real.slug}`);
    await page.getByTestId('course-enquire').click();
    await page.waitForURL(new RegExp(`/contact\\?course=${real.slug}#enquiry-form$`));
    await expect(page.locator('#enquiry-form select[name="course"]')).toHaveValue(real.slug);
    // An unknown or draft slug is ignored.
    await page.goto(`/contact?course=${SLUG}`);
    await expect(page.locator('#enquiry-form select[name="course"] option')).not.toHaveCount(1);
    await expect(page.locator('#enquiry-form select[name="course"]')).toHaveValue('');
  });

  test('mobile 375: sticky enquiry bar, nothing covered, no horizontal scroll', async ({ browser, baseURL }) => {
    const real = await realPublishedCourse();
    const mobile = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    const page = await mobile.newPage();
    await page.goto(`/courses/${real.slug}`);
    const bar = page.getByTestId('course-sticky-bar');
    await expect(bar).toBeVisible();
    await expect(page.getByTestId('course-sticky-card')).toBeHidden();
    await page.mouse.wheel(0, 2000);
    const m = await page.evaluate(() => {
      const b = document.querySelector('[data-testid="course-sticky-bar"]')!.getBoundingClientRect();
      const w = document.querySelector('.whatsapp-float-btn')!.getBoundingClientRect();
      const main = document.querySelector('main.course-page')!;
      return {
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        barTop: b.top,
        barBottom: b.bottom,
        barH: b.height,
        vh: window.innerHeight,
        waBottom: w.bottom,
        pad: parseFloat(getComputedStyle(main).paddingBottom),
      };
    });
    expect(m.scrollW).toBeLessThanOrEqual(m.clientW);
    expect(Math.round(m.barBottom)).toBe(m.vh); // pinned to the bottom while scrolling
    expect(m.waBottom).toBeLessThanOrEqual(m.barTop); // WhatsApp button sits above the bar
    expect(m.pad).toBeGreaterThanOrEqual(m.barH - 1); // the page reserves the bar's height
    await mobile.close();
  });
});

test.describe('publish lifecycle (slot swap when the 16-course cap is full)', () => {
  /** Course slugs linked from a page, in document order, without repeats. */
  async function courseLinks(request: APIRequestContext, path: string): Promise<string[]> {
    const html = await (await request.get(path, { headers: { 'Cache-Control': 'no-cache' } })).text();
    const slugs = [...html.matchAll(/href="\/courses\/([a-z0-9-]+)"/g)].map((m) => m[1]);
    return [...new Set(slugs)];
  }
  async function apiSlugs(request: APIRequestContext): Promise<string[]> {
    const body = (await (await request.get('/api/courses', { headers: { 'Cache-Control': 'no-cache' } })).json()) as { items: { slug: string }[] };
    return body.items.map((i) => i.slug);
  }
  async function dropdownHas(page: Page, title: string): Promise<boolean> {
    await page.goto('/contact');
    const select = page.locator('#enquiry-form select[name="course"]');
    await expect(select.locator('option').nth(1)).toBeAttached(); // options loaded from /api/courses
    return (await select.locator('option', { hasText: title }).count()) > 0;
  }

  test('draft → publish in position → cap message → slug rename 308 → unpublish removes it everywhere → delete; real course restored exactly', async ({
    playwright,
    baseURL,
    browser,
  }) => {
    test.setTimeout(300_000);
    const anon = await playwright.request.newContext({ baseURL });
    const visitorCtx = await browser.newContext({ baseURL });
    await visitorCtx.addInitScript(() => sessionStorage.setItem('novelle-loader-seen', 'true'));
    const visitor = await visitorCtx.newPage();
    const page = await ctx.newPage();
    const renamed = `${SLUG}-renamed`;
    const extra = `e2e-${run}-cap-check`;
    let swapped: Awaited<ReturnType<typeof unpublishSwapCourse>> | null = null;

    try {
      // 1. Free one slot by unpublishing the snapshotted real course (only when the cap is full).
      if ((await publishedCount()) >= MAX_PUBLISHED) swapped = await unpublishSwapCourse();
      expect(await publishedCount()).toBe(MAX_PUBLISHED - 1);

      // Put the test course 4th in listing order (between the real courses at positions 3 and 4),
      // so it must also appear in the homepage strip. Only the e2e row is written.
      const real = (await serviceClient().from('courses').select('slug, sort_order').eq('status', 'published').order('sort_order')).data ?? [];
      const position = real[2].sort_order + 5;
      const { error } = await serviceClient().from('courses').update({ sort_order: position }).eq('id', courseId);
      expect(error).toBeNull();
      const before = real[2].slug;
      const after = real[3].slug;

      // A body Heading 1, a second FAQ and one blank key detail, for the public checks below.
      const current = (await (await api.get(`/api/admin/courses/${courseId}`)).json()).course;
      const put = await api.put(`/api/admin/courses/${courseId}`, {
        data: {
          course: {
            ...current,
            eligibility: '',
            overview_html: `<h1>Body heading one</h1>${current.overview_html}`,
            faqs: [...current.faqs, { question: 'Second e2e question?', answer_html: '<p>Second answer.</p>' }],
          },
          expected_updated_at: current.updated_at,
        },
      });
      expect(put.status(), await put.text()).toBe(200);

      // 2. Publish from the editor.
      await page.goto(`/admin/courses/${courseId}`);
      await page.getByRole('button', { name: 'Publish' }).click();
      await expect(page.getByText('Published. The course is live.')).toBeVisible();
      expect(await publishedCount()).toBe(MAX_PUBLISHED);

      await expect.poll(() => publicStatus(anon, `/courses/${SLUG}`), { timeout: 30_000 }).toBe(200);
      const html = await (await anon.get(`/courses/${SLUG}`)).text();
      expect(html).toContain('"@type":"Course"');
      expect(html).toContain('"priceCurrency":"AED"');
      expect(html).toContain('"@type":"FAQPage"');
      const listing = await courseLinks(anon, '/courses');
      // The page groups courses by category (DECISIONS #112): categories in order of first
      // appearance, admin order inside each. The flat admin order still drives the homepage strip.
      const rows = (await serviceClient().from('courses').select('slug, category, sort_order').eq('status', 'published').order('sort_order')).data ?? [];
      expect(rows.map((r) => r.slug).slice(2, 5)).toEqual([before, SLUG, after]); // right position: 4th
      const cats = [...new Set(rows.map((r) => r.category))];
      const grouped = cats.flatMap((c) => rows.filter((r) => r.category === c).map((r) => r.slug));
      expect(listing.filter((s) => grouped.includes(s))).toEqual(grouped);
      if (swapped) expect(listing).not.toContain(swapped.row.slug);
      expect(await courseLinks(anon, '/')).toContain(SLUG); // homepage strip (first four)
      expect(await apiSlugs(anon)).toContain(SLUG);
      expect(await dropdownHas(visitor, TITLE)).toBe(true);
      expect(await (await anon.get('/sitemap.xml')).text()).toContain(`/courses/${SLUG}</loc>`);

      // 2b. One H1; a blank detail is hidden (C-03); hero image shared by default.
      await visitor.goto(`/courses/${SLUG}`);
      await expect(visitor.locator('h1')).toHaveText([TITLE]);
      await expect(visitor.locator('main.course-page h2', { hasText: 'Body heading one' })).toHaveCount(1);
      await expect(visitor.getByTestId('course-details')).toContainText('Duration');
      await expect(visitor.getByTestId('course-details')).not.toContainText('Eligibility');
      await expect(visitor.locator('main.course-page')).not.toContainText('N/A');
      await expect(visitor.locator('meta[property="og:image"]').first()).toHaveAttribute('content', hero.url);

      // 2c. Reorder modules and FAQs and set a social image; the public page follows (C-06, C-07, C-13).
      await page.reload();
      await section(page, 'curriculum').getByRole('button', { name: 'Move module 2 up' }).click();
      await section(page, 'faqs').getByRole('button', { name: /^Move (question|FAQ) 2 up/i }).click();
      const social = page.getByTestId('social-image');
      await social.getByRole('button', { name: 'Choose image' }).click();
      const picker = page.getByTestId('media-picker');
      await picker.getByLabel('Search images').fill(`${run}-social`);
      // Wait for the search to apply: pick the tile whose name matches, not whatever was first.
      await picker.getByTestId('media-tile').filter({ hasText: `${run}-social` }).first().click();
      await picker.getByRole('button', { name: 'Use image' }).click();
      await page.getByRole('button', { name: 'Update' }).click();
      await expect(page.getByText('Changes saved.')).toBeVisible();
      await visitor.goto(`/courses/${SLUG}`);
      const modules = visitor.getByTestId('course-curriculum').getByRole('button');
      await expect(modules).toHaveCount(2);
      await expect(modules.nth(0)).toContainText('Module Beta');
      await expect(modules.nth(1)).toContainText('Module Alpha');
      const questions = visitor.getByTestId('course-faqs').getByRole('button');
      await expect(questions.nth(0)).toContainText('Second e2e question?');
      await expect(questions.nth(1)).toContainText('Who is this e2e course for?');
      await expect(visitor.locator('meta[property="og:image"]').first()).toHaveAttribute('content', socialImage.url);
      await expect(visitor.locator('meta[property="og:image:alt"]').first()).toHaveAttribute('content', 'E2E course social');

      // 3. The cap is full again: publishing another course shows the limit message, nothing changes.
      const extraRes = await api.post('/api/admin/courses', { data: { course: coursePayload(extra) } });
      expect(extraRes.status()).toBe(201);
      await page.goto(`/admin/courses/${(await extraRes.json()).course.id}`);
      await page.getByRole('button', { name: 'Publish' }).click();
      await expect(page.getByTestId('course-limit-message')).toHaveText(
        'You already have 16 published courses, the maximum. Unpublish another course first, then publish this one.',
      );
      expect(await publishedCount()).toBe(MAX_PUBLISHED);

      // 4. Slug rename on the live course: the old address answers 308.
      await page.goto(`/admin/courses/${courseId}`);
      await page.getByLabel('Slug', { exact: true }).fill(renamed);
      await expect(page.getByText('permanent (308) redirect')).toBeVisible();
      await page.getByRole('button', { name: 'Update' }).click();
      await expect(page.getByText('Changes saved.')).toBeVisible();
      await expect.poll(async () => (await anon.get(`/courses/${SLUG}`, { maxRedirects: 0 })).status(), { timeout: 30_000 }).toBe(308);
      expect((await anon.get(`/courses/${SLUG}`, { maxRedirects: 0 })).headers().location).toContain(`/courses/${renamed}`);
      expect(await publicStatus(anon, `/courses/${renamed}`)).toBe(200);

      // 5. Unpublish: gone from its page, the old slug, /courses, the homepage, the enquiry dropdown, the sitemap.
      await page.getByRole('button', { name: 'Unpublish' }).click();
      await expect(page.getByText('Unpublished.')).toBeVisible();
      await expect.poll(() => publicStatus(anon, `/courses/${renamed}`), { timeout: 30_000 }).toBe(404);
      expect(await publicStatus(anon, `/courses/${SLUG}`)).toBe(404);
      expect(await courseLinks(anon, '/courses')).not.toContain(renamed);
      expect(await courseLinks(anon, '/')).not.toContain(renamed);
      expect(await apiSlugs(anon)).not.toContain(renamed);
      expect(await dropdownHas(visitor, TITLE)).toBe(false);
      expect(await (await anon.get('/sitemap.xml')).text()).not.toContain(renamed);

      // 6. Restore the real course before the delete, so the delete's revalidation refreshes the
      //    listing, homepage and dropdown with it back in place.
      if (swapped) {
        await restoreSwappedCourse();
        swapped = null;
      }
      const del = await api.delete(`/api/admin/courses/${courseId}`);
      expect(del.status()).toBe(204);
      expect(await publicStatus(anon, `/courses/${renamed}`)).toBe(404);
      expect((await api.get(`/api/admin/courses/${courseId}`)).status()).toBe(404);
    } finally {
      // Whatever happened above: free the slot, then put the real course back exactly (throws with the SQL if it can't).
      await cleanupCourseFixtures(run);
      const restored = await restoreSwappedCourse();
      if (restored.restored) swapped = null;
    }

    // 7. The site ends as it started: 16 published, the restored course live and listed in its old place.
    const snap = readSwap();
    if (snap) {
      expect(await publishedCount()).toBe(MAX_PUBLISHED);
      await expect.poll(() => publicStatus(anon, `/courses/${snap.row.slug}`), { timeout: 120_000, intervals: [2_000, 5_000] }).toBe(200);
      await expect.poll(async () => courseLinks(anon, '/courses'), { timeout: 120_000, intervals: [2_000, 5_000] }).toContain(snap.row.slug); // grouped by category, so not necessarily last
      await expect.poll(async () => apiSlugs(anon), { timeout: 120_000, intervals: [2_000, 5_000] }).toContain(snap.row.slug);
    }
    await anon.dispose();
    await visitorCtx.close();
    await page.close();
  });
});
