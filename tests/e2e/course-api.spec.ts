/**
 * Course and trainer API contract (C-02..C-11, A-04): every new route answers 401 without a session
 * (auth.spec.ts discovers them), 403 for a session that may not use it, 400 with field errors for
 * bad input, 409 for stale writes and for the 16-course cap, and 2xx for a content editor.
 * The real published courses are only read; everything created is an e2e draft, removed afterwards.
 */
import { expect, test, type APIRequestContext, type BrowserContext } from '@playwright/test';
import { missingServiceRole, readState, serviceClient, type E2EState } from './support/e2e-users';
import { runId, staffContext } from './support/blog';
import { MAX_PUBLISHED, cleanupCourseFixtures, coursePayload, publishedCount } from './support/courses';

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
const slug = (s: string) => `e2e-${run}-${s}`;

test.beforeAll(async ({ browser, baseURL }) => {
  test.skip(Boolean(missing), missing ?? '');
  await cleanupCourseFixtures(run);
  editor = await staffContext(browser, users().courseEditor, baseURL);
  api = editor.request;
});

test.afterAll(async () => {
  await editor?.close();
  if (!missing) await cleanupCourseFixtures(run);
});

async function create(s: string, extra: Record<string, unknown> = {}) {
  const res = await api.post('/api/admin/courses', { data: { course: coursePayload(slug(s), extra) } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()).course as { id: string; slug: string; updated_at: string; status: string };
}

test('a password-only session (MFA pending) gets 403 on every course and trainer route', async ({ browser, baseURL }) => {
  const mfa = await staffContext(browser, users().mfa, baseURL);
  const routes: [string, string][] = [
    ['GET', '/api/admin/courses'],
    ['POST', '/api/admin/courses'],
    ['GET', `/api/admin/courses/${NIL}`],
    ['PUT', `/api/admin/courses/${NIL}`],
    ['DELETE', `/api/admin/courses/${NIL}`],
    ['POST', `/api/admin/courses/${NIL}/duplicate`],
    ['POST', `/api/admin/courses/${NIL}/status`],
    ['POST', '/api/admin/courses/reorder'],
    ['GET', '/api/admin/courses/slug-check?slug=x'],
    ['GET', `/api/admin/preview?type=course&id=${NIL}`],
    ['GET', '/api/admin/trainers'],
    ['POST', '/api/admin/trainers'],
    ['PATCH', `/api/admin/trainers/${NIL}`],
    ['DELETE', `/api/admin/trainers/${NIL}`],
  ];
  for (const [method, url] of routes) {
    const res = await mfa.request.fetch(url, { method, data: method === 'GET' || method === 'DELETE' ? undefined : {}, maxRedirects: 0 });
    expect(res.status(), `${method} ${url}`).toBe(403);
  }
  await mfa.close();
});

test('courses: 400 with field errors, 415 for non-JSON, 404 for unknown ids', async () => {
  const bad = await api.post('/api/admin/courses', {
    data: { course: { title: '', slug: 'Not A Slug', hero_image_url: '/academy-images/x.png', batches: [{ label: 'B', start_date: '2027-02-10', end_date: '2027-02-01' }], faqs: [{ question: 'Q', answer_html: '' }] } },
  });
  expect(bad.status()).toBe(400);
  const body = await bad.json();
  expect(body.code).toBe('VALIDATION');
  expect(Object.keys(body.fieldErrors)).toEqual(expect.arrayContaining(['title', 'slug', 'hero_image_alt', 'batches.0.end_date', 'faqs.0.answer_html']));

  const foreignImg = await api.post('/api/admin/courses', {
    data: { course: coursePayload(slug('foreign'), { overview_html: '<p><img src="https://evil.example/x.png" alt="x"></p>' }) },
  });
  expect(foreignImg.status()).toBe(400);
  expect((await foreignImg.json()).fieldErrors).toHaveProperty('overview_html');

  const form = await api.post('/api/admin/courses', { form: { title: 'x' } });
  expect(form.status()).toBe(415);

  expect((await api.get(`/api/admin/courses/${NIL}`)).status()).toBe(404);
  expect((await api.get('/api/admin/courses/not-a-uuid')).status()).toBe(404);
  expect((await api.delete(`/api/admin/courses/${NIL}`)).status()).toBe(404);
  const putNoVersion = await api.put(`/api/admin/courses/${NIL}`, { data: { course: coursePayload(slug('x')) } });
  expect(putNoVersion.status()).toBe(400);
});

test('courses: create with children, read back in order, sanitised', async () => {
  const c = await create('children', {
    overview_html: '<p>Hi<script>alert(1)</script></p><p onclick="x()">there</p>',
    modules: [{ title: 'One', description_html: '<p>first</p>' }, { title: 'Two' }],
    faqs: [{ question: 'Q1?', answer_html: '<p>A1<img src="/academy-images/x.png" alt="a" onerror=alert(1)></p>' }],
    batches: [{ label: 'March', start_date: '2027-03-01', end_date: '2027-03-31', schedule_note: 'Weekends' }],
  });
  const res = await api.get(`/api/admin/courses/${c.id}`);
  expect(res.status()).toBe(200);
  const got = (await res.json()).course;
  expect(got.overview_html).not.toMatch(/script|onclick/i);
  expect(got.modules.map((m: { title: string }) => m.title)).toEqual(['One', 'Two']);
  expect(got.faqs[0].answer_html).not.toMatch(/onerror/i);
  expect(got.batches[0]).toMatchObject({ label: 'March', start_date: '2027-03-01', end_date: '2027-03-31' });
  expect(got.created_by).toBe(users().courseEditor.id);
  expect(got.updated_by).toBe(users().courseEditor.id);
});

test('courses: stale update → 409 STALE; current version → 200', async () => {
  const c = await create('stale');
  const first = await api.put(`/api/admin/courses/${c.id}`, { data: { course: coursePayload(c.slug, { tagline: 'v2' }), expected_updated_at: c.updated_at } });
  expect(first.status()).toBe(200);
  const stale = await api.put(`/api/admin/courses/${c.id}`, { data: { course: coursePayload(c.slug, { tagline: 'v3' }), expected_updated_at: c.updated_at } });
  expect(stale.status()).toBe(409);
  expect((await stale.json()).code).toBe('STALE');
});

test('courses: duplicate slug → 400 on the slug field; slug-check reports it', async () => {
  const a = await create('dup');
  const clash = await api.post('/api/admin/courses', { data: { course: coursePayload(a.slug) } });
  expect(clash.status()).toBe(400);
  expect((await clash.json()).fieldErrors).toHaveProperty('slug');
  const check = await (await api.get(`/api/admin/courses/slug-check?slug=${a.slug}`)).json();
  expect(check).toMatchObject({ available: false, valid: true });
  const self = await (await api.get(`/api/admin/courses/slug-check?slug=${a.slug}&id=${a.id}`)).json();
  expect(self.available).toBe(true);
  const invalid = await (await api.get('/api/admin/courses/slug-check?slug=Bad%20Slug')).json();
  expect(invalid.valid).toBe(false);
});

test('courses: publishing past the cap → 409 COURSE_LIMIT with a plain message (cap full)', async () => {
  const count = await publishedCount();
  test.skip(count < MAX_PUBLISHED, `only ${count} published: the cap path needs ${MAX_PUBLISHED}`);
  const c = await create('cap');
  for (const res of [
    await api.post(`/api/admin/courses/${c.id}/status`, { data: { status: 'published', expected_updated_at: c.updated_at } }),
    await api.put(`/api/admin/courses/${c.id}`, { data: { course: coursePayload(c.slug, { status: 'published' }), expected_updated_at: c.updated_at } }),
    await api.post('/api/admin/courses', { data: { course: coursePayload(slug('cap-new'), { status: 'published' }) } }),
  ]) {
    expect(res.status()).toBe(409);
    const body = await res.json();
    expect(body.code).toBe('COURSE_LIMIT');
    expect(body.error).toBe('You already have 16 published courses, the maximum. Unpublish another course first, then publish this one.');
    expect(body.error).not.toMatch(/P0001|trigger|exception/i);
  }
  expect(await publishedCount()).toBe(count);
});

test('courses: status route validates; duplicate makes a draft copy; delete', async () => {
  const c = await create('status');
  const bad = await api.post(`/api/admin/courses/${c.id}/status`, { data: { status: 'archived' } });
  expect(bad.status()).toBe(400);
  const dup = await api.post(`/api/admin/courses/${c.id}/duplicate`, { data: {} });
  expect(dup.status()).toBe(201);
  const copy = (await dup.json()).course;
  expect(copy.status).toBe('draft');
  expect(copy.slug).toBe(`${c.slug}-copy`);
  expect((await api.delete(`/api/admin/courses/${copy.id}`)).status()).toBe(204);
  expect((await api.get(`/api/admin/courses/${copy.id}`)).status()).toBe(404);
});

test('reorder: incomplete list → 409; complete list with only test drafts moved → 200, real order untouched', async () => {
  const a = await create('order-a');
  const b = await create('order-b');
  const list = await (await api.get('/api/admin/courses')).json();
  const ids: string[] = list.all.map((r: { id: string }) => r.id);
  const realBefore = list.all.filter((r: { slug: string }) => !r.slug.startsWith('e2e-')).map((r: { slug: string; sort_order: number }) => `${r.slug}:${r.sort_order}`);

  const partial = await api.post('/api/admin/courses/reorder', { data: { ids: ids.slice(1) } });
  expect(partial.status()).toBe(409);
  expect((await partial.json()).code).toBe('STALE');
  expect((await api.post('/api/admin/courses/reorder', { data: { ids: ['nope'] } })).status()).toBe(400);

  // Swap the two test drafts (both at the end of the list); every real course keeps its slot.
  const swapped = ids.map((id) => (id === a.id ? b.id : id === b.id ? a.id : id));
  const ok = await api.post('/api/admin/courses/reorder', { data: { ids: swapped } });
  expect(ok.status()).toBe(200);
  const after = await (await api.get('/api/admin/courses')).json();
  const order = after.all.map((r: { id: string }) => r.id);
  expect(order.indexOf(b.id)).toBeLessThan(order.indexOf(a.id));
  const realAfter = after.all.filter((r: { slug: string }) => !r.slug.startsWith('e2e-')).map((r: { slug: string; sort_order: number }) => `${r.slug}:${r.sort_order}`);
  expect(realAfter).toEqual(realBefore);
});

test('trainers: CRUD, unique slug, delete detaches from courses (course kept)', async () => {
  const bad = await api.post('/api/admin/trainers', { data: { name: '', slug: 'Bad', photo_url: '/academy-images/x.png' } });
  expect(bad.status()).toBe(400);
  expect(Object.keys((await bad.json()).fieldErrors)).toEqual(expect.arrayContaining(['name', 'slug', 'photo_alt']));

  const created = await api.post('/api/admin/trainers', { data: { name: 'E2E Trainer', slug: slug('trainer'), credentials: 'CIBTAC', bio: 'Bio' } });
  expect(created.status()).toBe(201);
  const t = (await created.json()).item;
  const clash = await api.post('/api/admin/trainers', { data: { name: 'Other', slug: slug('trainer') } });
  expect(clash.status()).toBe(409);
  expect((await clash.json()).fieldErrors).toHaveProperty('slug');

  const course = await create('with-trainer', { trainer_ids: [t.id] });
  const list = (await (await api.get('/api/admin/trainers')).json()).items as { id: string; courses: { id: string }[] }[];
  expect(list.find((x) => x.id === t.id)?.courses.map((c) => c.id)).toEqual([course.id]);

  const patched = await api.patch(`/api/admin/trainers/${t.id}`, { data: { name: 'E2E Trainer 2', slug: slug('trainer') } });
  expect(patched.status()).toBe(200);
  expect((await patched.json()).item.name).toBe('E2E Trainer 2');

  expect((await api.delete(`/api/admin/trainers/${t.id}`)).status()).toBe(204);
  expect((await api.delete(`/api/admin/trainers/${t.id}`)).status()).toBe(404);
  const kept = (await (await api.get(`/api/admin/courses/${course.id}`)).json()).course;
  expect(kept.trainer_ids).toEqual([]);

  const ghost = await api.put(`/api/admin/courses/${course.id}`, { data: { course: coursePayload(course.slug, { trainer_ids: [t.id] }), expected_updated_at: kept.updated_at } });
  expect(ghost.status()).toBe(400);
  expect((await ghost.json()).fieldErrors).toHaveProperty('trainer_ids');
});

test('public course list for the enquiry forms: published only, no drafts', async ({ request }) => {
  await create('hidden-draft');
  const res = await request.get('/api/courses');
  expect(res.status()).toBe(200);
  const { items } = (await res.json()) as { items: { slug: string; title: string }[] };
  const { data } = await serviceClient().from('courses').select('slug').eq('status', 'published');
  expect(new Set(items.map((i) => i.slug))).toEqual(new Set((data ?? []).map((d) => d.slug)));
  expect(items.some((i) => i.slug.startsWith(`e2e-${run}`))).toBe(false);
  expect(Object.keys(items[0]).sort()).toEqual(['slug', 'title']);
});
