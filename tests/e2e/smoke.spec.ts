import { expect, test } from '@playwright/test';

test('home page loads with no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/Al Novelle/);
  await page.waitForLoadState('networkidle');

  expect(errors, `console errors:\n${errors.join('\n')}`).toEqual([]);
});

test('a testimonial without its own photo shows initials, never a founder photo', async ({ page }) => {
  await page.goto('/');
  const reviews = page.locator('#reviews');
  await reviews.getByRole('button', { name: 'Next review' }).click();
  await expect(reviews).toContainText('Aisha Al Mansoori');
  await expect(reviews.getByTestId('testimonial-initials')).toHaveText('AM');
  await expect(reviews.locator('img[src*="founders"], img[srcset*="founders"]')).toHaveCount(0);
});

test('an article by the academy names the Organization as its author', async ({ page }) => {
  await page.goto('/blog/understanding-laser-hair-removal-safety-skin-types');
  const [article] = JSON.parse((await page.locator('script[type="application/ld+json"]:not([data-testid="site-jsonld"])').textContent()) ?? '[]');
  expect(article['@type']).toBe('BlogPosting');
  expect(article.author).toEqual({ '@id': expect.stringMatching(/\/#organization$/) });
});
