import type { Page } from '@playwright/test';

/**
 * Make a page deterministic for screenshots:
 * - skip the session-gated loading screen and stop long auto-rotate intervals,
 * - force scroll-reveal sections visible,
 * - kill CSS animations/transitions and hide the custom cursor,
 * - wait for fonts and every image, including lazy ones (scroll through the page).
 * Reduced motion is set globally in playwright.config.ts.
 */
export async function prepareForScreenshot(page: Page) {
  await page.addInitScript(() => {
    try {
      window.sessionStorage.setItem('novelle-loader-seen', 'true');
    } catch {
      // sessionStorage can be unavailable on some origins; the loader then simply runs.
    }
    // Auto-rotating carousels (e.g. FoundersSection, 6.5s) ignore reduced motion.
    // Neutralise long intervals so the first slide is always the one captured.
    const nativeSetInterval = window.setInterval.bind(window);
    window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) =>
      (timeout ?? 0) >= 3000
        ? 0
        : nativeSetInterval(handler, timeout, ...args)) as typeof window.setInterval;
  });
}

const FREEZE_CSS = `
  *, *::before, *::after {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    animation-iteration-count: 1 !important;
    animation-play-state: paused !important;
    transition: none !important;
    scroll-behavior: auto !important;
    caret-color: transparent !important;
  }
  main, .scroll-reveal, section {
    opacity: 1 !important;
    transform: none !important;
  }
  .custom-cursor, [class*="cursor-dot"], [class*="cursor-ring"] { display: none !important; }
`;

export async function settle(page: Page) {
  await page.addStyleTag({ content: FREEZE_CSS });
  await page.evaluate(() => document.body.classList.add('loaded'));

  // Scroll through the page so lazy images and observers fire, then return to the top.
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.8));
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });

  await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = Array.from(document.images);
    imgs.forEach((img) => {
      img.loading = 'eager';
    });
    await Promise.all(
      imgs.map((img) =>
        img.complete && img.naturalWidth > 0
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
              setTimeout(resolve, 10_000);
            }),
      ),
    );
  });
  await page.waitForLoadState('networkidle');
}
