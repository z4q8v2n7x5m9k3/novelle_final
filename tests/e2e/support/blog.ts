/**
 * Shared helpers for the blog CMS e2e suites (B-xx, M-xx). Everything they create is named with
 * E2E_SLUG_PREFIX (posts, categories, tags, authors) or E2E_FILE_PREFIX (media), and
 * cleanupBlogFixtures() removes all of it, including leftovers of an aborted earlier run.
 * Uses the service role from .env.local; never touches the owner account or real content.
 */
import crypto from 'node:crypto';
import sharp from 'sharp';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { watchContext } from './csp';
import { serviceClient, type E2EUser } from './e2e-users';

export const E2E_SLUG_PREFIX = 'e2e-';
export const E2E_FILE_PREFIX = 'e2e-upload';

export function runId(): string {
  return crypto.randomBytes(3).toString('hex');
}

/** Fresh "client IP" per context, so per-IP sign-in rate limits never leak between tests. */
export function randomIp(): string {
  return `198.18.${crypto.randomInt(0, 255)}.${crypto.randomInt(1, 255)}`;
}

export async function signIn(page: Page, user: Pick<E2EUser, 'email' | 'password'>) {
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/admin') && !url.pathname.startsWith('/admin/login'));
}

/** A signed-in browser context (cookies shared by context.request). */
export async function staffContext(browser: Browser, user: E2EUser, baseURL: string | undefined): Promise<BrowserContext> {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': randomIp() } });
  watchContext(context);
  const page = await context.newPage();
  await signIn(page, user);
  await page.close();
  return context;
}

/** A real PNG with EXIF-free pixels, small enough to upload quickly. */
export async function samplePng(width = 640, height = 400): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 152, g: 106, b: 62 } } })
    .png()
    .toBuffer();
}

export function postPayload(slug: string, extra: Record<string, unknown> = {}) {
  return {
    title: `E2E ${slug}`,
    slug,
    content_html: '<p>End-to-end test article body.</p>',
    status: 'draft',
    ...extra,
  };
}

/**
 * Deletes e2e posts, terms and media assets (with their storage objects). With `run`, only that
 * run's fixtures (so parallel spec files never delete each other's); without it, every leftover
 * (global setup and teardown).
 */
export async function cleanupBlogFixtures(run?: string): Promise<void> {
  const db = serviceClient();
  const like = run ? `${E2E_SLUG_PREFIX}${run}-%` : `${E2E_SLUG_PREFIX}%`;
  await db.from('posts').delete().like('slug', like);
  await db.from('slug_history').delete().like('old_slug', like);
  for (const table of ['categories', 'tags', 'authors'] as const) {
    await db.from(table).delete().like('slug', like);
  }
  const fileLike = run ? `${E2E_FILE_PREFIX}-${run}-%` : `${E2E_FILE_PREFIX}%`;
  const { data: media } = await db.from('media_assets').select('id, storage_path').like('original_name', fileLike);
  if (media && media.length > 0) {
    await db.storage.from('media').remove(media.map((m) => m.storage_path));
    await db.from('media_assets').delete().in('id', media.map((m) => m.id));
  }
}
