/**
 * Admin authentication and access control (A-02..A-09), against the configured Supabase project.
 * Runs on the w1440 project only (auth behaviour does not depend on viewport).
 * User-backed tests need SUPABASE_SERVICE_ROLE_KEY; without it they skip with the reason.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { generateSync } from 'otplib';
import { createChunks } from '@supabase/ssr';
import type { Session } from '@supabase/supabase-js';
import { anonClient, missingServiceRole, readState, serviceClient, type E2EState, type E2EUser } from './support/e2e-users';

const missing = missingServiceRole();

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'w1440', 'auth suite runs once, on w1440');
  // Fresh "client IP" per test so per-IP rate limits never leak between tests or runs.
  const ip = `198.18.${crypto.randomInt(0, 255)}.${crypto.randomInt(1, 255)}`;
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': ip });
});

function users(): E2EState {
  const state = readState();
  if (!state) throw new Error('e2e users were not created by global setup');
  return state;
}

async function signIn(page: Page, user: Pick<E2EUser, 'email' | 'password'>, from = '/admin/login') {
  await page.goto(from);
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

const AUTH_COOKIE = `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://none').hostname.split('.')[0]}-auth-token`;

/** The session cookie exactly as the app's Supabase client stores it. */
async function putSession(page: Page, session: Session, baseURL: string) {
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`;
  await page.context().addCookies(createChunks(AUTH_COOKIE, value).map((c) => ({ ...c, url: baseURL, httpOnly: true, sameSite: 'Lax' as const })));
}

async function readSession(page: Page): Promise<Session> {
  const cookies = (await page.context().cookies()).filter((c) => c.name.startsWith(AUTH_COOKIE)).sort((a, b) => (a.name < b.name ? -1 : 1));
  return JSON.parse(Buffer.from(cookies.map((c) => c.value).join('').replace(/^base64-/, ''), 'base64url').toString('utf8'));
}

async function apiSession(user: Pick<E2EUser, 'email' | 'password'>) {
  const client = anonClient();
  const { data, error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  expect(error).toBeNull();
  return { client, session: data.session! };
}

// ---------------------------------------------------------------------------------------------
// No accounts needed
// ---------------------------------------------------------------------------------------------

test('signed-out visitor is sent to login with a next path', async ({ page }) => {
  await page.goto('/admin/users');
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fusers$/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  // The public site hides <main> until its loader finishes; the admin must not inherit that.
  await expect(page.locator('main')).toHaveCSS('opacity', '1');
});

test('login ignores an off-site next (open redirect)', async ({ page }) => {
  for (const next of ['https://evil.com', '//evil.com', '/\\evil.com', '%2F%2Fevil.com']) {
    await page.goto(`/admin/login?next=${encodeURIComponent(next)}`);
    await expect(page.locator('input[name="next"]')).toHaveValue('/admin');
  }
});

test('admin pages are noindex', async ({ request }) => {
  const res = await request.get('/admin/login');
  expect(res.headers()['x-robots-tag']).toContain('noindex');
});

/** Every Route Handler under src/app/api/admin, read from the filesystem. */
function adminRoutes(): { url: string; method: string }[] {
  const root = path.resolve(__dirname, '..', '..', 'src', 'app', 'api', 'admin');
  const out: { url: string; method: string }[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'route.ts') {
        const rel = path.relative(root, path.dirname(full)).split(path.sep).filter(Boolean);
        const url = `/api/admin/${rel.map((s) => (s.startsWith('[') ? '00000000-0000-4000-8000-000000000000' : s)).join('/')}`.replace(/\/$/, '');
        const src = fs.readFileSync(full, 'utf8');
        for (const m of src.matchAll(/export\s+(?:async\s+function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g)) {
          out.push({ url, method: m[1] });
        }
      }
    }
  };
  walk(root);
  return out;
}

test('the legacy blog and settings APIs are gone (P3, P5)', async ({ request }) => {
  for (const url of ['/api/blogs', '/api/blogs/understanding-laser-hair-removal-safety-skin-types', '/api/admin/upload', '/api/settings']) {
    expect((await request.get(url)).status(), url).toBe(404);
  }
});

test('every /api/admin route returns 401 without a session', async ({ request }) => {
  const routes = adminRoutes();
  expect(routes.length).toBeGreaterThanOrEqual(20);
  for (const { url, method } of routes) {
    const res = await request.fetch(url, { method, headers: { 'Content-Type': 'application/json' }, data: method === 'GET' ? undefined : '{}' });
    expect(res.status(), `${method} ${url}`).toBe(401);
  }
});

// ---------------------------------------------------------------------------------------------
// Need throwaway accounts (service role)
// ---------------------------------------------------------------------------------------------

test.describe('with test accounts', () => {
  test.skip(Boolean(missing), missing ?? '');

  test('wrong password shows one generic error; the 6th attempt is rate-limited', async ({ page }) => {
    const email = `novelle-e2e-nobody-${crypto.randomBytes(4).toString('hex')}@example.com`;
    for (let i = 1; i <= 5; i++) {
      await signIn(page, { email, password: 'wrong-password-1' });
      await expect(page.locator('.adm-alert--error')).toHaveText(/Email or password is incorrect\./);
    }
    await signIn(page, { email, password: 'wrong-password-1' });
    await expect(page.locator('.adm-alert--error')).toHaveText(/Too many attempts\. Try again in \d+ minutes?\./);
  });

  test('a real account with the wrong password gets the same generic error', async ({ page }) => {
    await signIn(page, { email: users().editor.email, password: 'definitely-wrong-9' });
    await expect(page.locator('.adm-alert--error')).toHaveText(/Email or password is incorrect\./);
  });

  test('login returns to next, dashboard renders, logout ends the session', async ({ page }) => {
    await signIn(page, users().admin, '/admin/login?next=%2Fadmin%2Fusers');
    await expect(page).toHaveURL(/\/admin\/users$/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();

    // A-04: the session lives only in httpOnly cookies, out of reach of page scripts.
    const authCookies = (await page.context().cookies()).filter((c) => /^sb-.*auth-token/.test(c.name));
    expect(authCookies.length).toBeGreaterThan(0);
    for (const c of authCookies) expect(c).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
    expect(await page.evaluate(() => document.cookie + JSON.stringify(localStorage))).not.toContain('auth-token');

    await page.goto('/admin');
    await expect(page.getByTestId('stat-published-posts')).toBeVisible();
    await expect(page.getByTestId('stat-published-courses')).toContainText('of 16');

    await page.getByRole('button', { name: 'Log out' }).first().click();
    await expect(page).toHaveURL(/\/admin\/login\?notice=signed-out/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test('signed-in user on login with an off-site next lands on the dashboard', async ({ page }) => {
    await signIn(page, users().admin, `/admin/login?next=${encodeURIComponent('https://evil.com')}`);
    await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
    await page.goto(`/admin/login?next=${encodeURIComponent('//evil.com')}`);
    await expect(page).toHaveURL(/\/admin$/);
  });

  test('content editor gets 403 on Users (page and API)', async ({ page }) => {
    await signIn(page, users().editor);
    await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0);

    const res = await page.goto('/admin/users');
    expect(res?.status()).toBe(403);
    await expect(page.getByRole('heading', { name: /don.t have access/ })).toBeVisible();

    const api = await page.request.get('/api/admin/users');
    expect(api.status()).toBe(403);
    const post = await page.request.post('/api/admin/users', { data: { email: 'x@example.com', fullName: 'X', role: 'admin' } });
    expect(post.status()).toBe(403);
  });

  test('admin sees the users list', async ({ page }) => {
    const { admin, editor } = users();
    await signIn(page, admin);
    await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
    await page.goto('/admin/users');
    await expect(page.getByRole('table', { name: 'Staff accounts' }).getByText(editor.email, { exact: true })).toBeVisible();

    // Two-step column reflects the MFA test account's verified factor.
    const mfaRow = page.getByRole('table', { name: 'Staff accounts' }).locator('tbody tr').filter({ hasText: users().mfa.email });
    await expect(mfaRow.getByText('On', { exact: true })).toBeVisible();
  });

  test('MFA: aal1 session is refused until the TOTP code is entered', async ({ page }) => {
    const { mfa } = users();
    await signIn(page, mfa);
    await expect(page).toHaveURL(/\/admin\/mfa/, { timeout: 20_000 });

    // Password alone (aal1) must not open admin pages or APIs.
    const api = await page.request.get('/api/admin/users');
    expect(api.status()).toBe(403);
    expect((await api.json()).code).toBe('MFA_REQUIRED');
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/admin\/mfa\?next=%2Fadmin%2Fusers/);

    await page.getByLabel('6-digit code').fill(generateSync({ secret: mfa.totpSecret! }));
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page).toHaveURL(/\/admin\/users$/);
    expect((await page.request.get('/api/admin/users')).status()).toBe(200);
  });

  test('password reset through a recovery link', async ({ page }) => {
    const { reset } = users();
    const { data, error } = await serviceClient().auth.admin.generateLink({ type: 'recovery', email: reset.email });
    expect(error).toBeNull();
    const tokenHash = data.properties?.hashed_token;
    expect(tokenHash).toBeTruthy();

    await page.goto(`/admin/auth/confirm?token_hash=${tokenHash}&type=recovery&next=%2Fadmin%2Freset-password`);
    await expect(page).toHaveURL(/\/admin\/reset-password$/);
    const newPassword = `${crypto.randomBytes(12).toString('base64url')}b2`;
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm new password').fill(newPassword);
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page).toHaveURL(/\/admin\?notice=password-updated/);

    await page.getByRole('button', { name: 'Log out' }).first().click();
    await expect(page).toHaveURL(/notice=signed-out/);
    await signIn(page, reset); // A-03: the old password no longer works
    await expect(page.locator('.adm-alert--error')).toHaveText(/Email or password is incorrect\./);
    await signIn(page, { email: reset.email, password: newPassword });
    await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  });

  test('a user nobody gave a role has no access: sign-in, every admin API, pages and REST', async ({ page, baseURL }) => {
    const { norole } = users();
    const { data: profile } = await serviceClient().from('profiles').select('role').eq('id', norole.id).single();
    expect(profile).toEqual({ role: null });

    await signIn(page, norole);
    await expect(page.locator('.adm-alert--error')).toHaveText(/Email or password is incorrect\./);

    // Even with a genuine session cookie.
    const { client, session } = await apiSession(norole);
    await putSession(page, session, baseURL!);
    for (const { url, method } of adminRoutes()) {
      const res = await page.request.fetch(url, { method, headers: { 'Content-Type': 'application/json' }, data: method === 'GET' ? undefined : '{}', maxRedirects: 0 });
      expect(res.status(), `${method} ${url}`).toBe(403);
    }
    expect((await page.goto('/admin'))?.status()).toBe(403);

    // Straight to the database API: nothing to read, nothing can be written.
    for (const table of ['profiles', 'media_assets']) expect((await client.from(table).select('*')).data ?? [], table).toEqual([]);
    expect((await client.from('posts').select('id').eq('status', 'draft')).data ?? []).toEqual([]);
    expect((await client.from('courses').select('id').eq('status', 'draft')).data ?? []).toEqual([]);
    const slug = `e2e-norole-${crypto.randomBytes(3).toString('hex')}`;
    expect((await client.from('posts').insert({ title: 'E2E', slug })).error).not.toBeNull();
    expect((await client.from('courses').insert({ title: 'E2E', slug })).error).not.toBeNull();
    expect((await client.rpc('save_post', { p_id: null, p_expected_updated_at: null, p_post: { title: 'E2E', slug, content_html: 'x' }, p_category_ids: [], p_tag_ids: [] })).error).not.toBeNull();
    expect((await client.from('profiles').update({ role: 'admin' }).eq('id', norole.id).select()).data ?? []).toEqual([]);
    expect((await serviceClient().from('posts').select('id').eq('slug', slug)).data).toEqual([]);
  });

  test('the database refuses a password-only session of a user with two-step verification', async () => {
    const { client } = await apiSession(users().mfa);
    const slug = `e2e-aal1-${crypto.randomBytes(3).toString('hex')}`;
    expect((await client.from('posts').insert({ title: 'E2E', slug })).error).not.toBeNull();
    expect((await client.from('media_assets').select('id')).data ?? []).toEqual([]);
    expect((await client.from('profiles').select('id')).data).toEqual([{ id: users().mfa.id }]); // an admin, but only their own row
  });

  test('an expired access token is refreshed and the session continues (A-04)', async ({ page, baseURL }) => {
    const { session } = await apiSession(users().courseEditor);
    // Expired, and unusable even if it were tried: only the refresh token can keep the session alive.
    await putSession(page, { ...session, access_token: `${session.access_token.slice(0, -8)}AAAAAAAA`, expires_at: Math.floor(Date.now() / 1000) - 600, expires_in: 0 }, baseURL!);

    await page.goto('/admin/blog');
    await expect(page).toHaveURL(/\/admin\/blog$/);
    await expect(page.getByRole('heading', { name: 'Blog', level: 1 })).toBeVisible();
    const renewed = await readSession(page);
    expect(renewed.expires_at!).toBeGreaterThan(Date.now() / 1000 + 60);
    expect(renewed.refresh_token).not.toBe(session.refresh_token);
    expect((await page.request.get('/api/admin/posts')).status()).toBe(200);
  });

  test('a used or bogus recovery link is rejected', async ({ page }) => {
    await page.goto('/admin/auth/confirm?token_hash=not-a-real-token&type=recovery&next=%2Fadmin%2Freset-password');
    await expect(page).toHaveURL(/\/admin\/login\?notice=link-invalid/);
  });
});

// ---------------------------------------------------------------------------------------------
// docs/screenshots (opt-in: CAPTURE_ADMIN_SCREENSHOTS=1). Not assertions; refreshes the guide images.
// ---------------------------------------------------------------------------------------------

test.describe('admin screenshots', () => {
  test.skip(process.env.CAPTURE_ADMIN_SCREENSHOTS !== '1', 'set CAPTURE_ADMIN_SCREENSHOTS=1 to refresh docs/screenshots');
  const dir = path.resolve(__dirname, '..', '..', 'docs', 'screenshots');

  test('login', async ({ page }) => {
    fs.mkdirSync(dir, { recursive: true });
    await page.goto('/admin/login');
    await page.screenshot({ path: path.join(dir, 'admin-login.png'), fullPage: true });
    await page.goto('/admin/forgot-password');
    await page.screenshot({ path: path.join(dir, 'admin-forgot-password.png'), fullPage: true });
  });

  test('dashboard and users', async ({ page }) => {
    test.skip(Boolean(missing), missing ?? '');
    fs.mkdirSync(dir, { recursive: true });
    await signIn(page, users().admin);
    await expect(page.getByTestId('stat-published-posts')).toBeVisible();
    await page.screenshot({ path: path.join(dir, 'admin-dashboard.png'), fullPage: true });
    for (const name of ['account', 'categories', 'trainers']) {
      await page.goto(`/admin/${name}`, { waitUntil: 'networkidle' });
      await page.screenshot({ path: path.join(dir, `admin-${name}.png`), fullPage: true });
    }
    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible();
    // Mask every real (non-test) account so no personal email ends up in the repo.
    const realRows = page.getByRole('table', { name: 'Staff accounts' }).locator('tbody tr').filter({ hasNotText: 'novelle-e2e-' });
    await page.screenshot({ path: path.join(dir, 'admin-users.png'), fullPage: true, mask: [realRows], maskColor: '#f3e9dc' });
  });
});
