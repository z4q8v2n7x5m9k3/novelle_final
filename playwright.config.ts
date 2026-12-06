import { defineConfig, devices } from '@playwright/test';

// TEST_PORT lets the suite run when 3000 is taken by another local app.
const PORT = Number(process.env.TEST_PORT || 3000);
const externalBaseURL = process.env.TEST_BASE_URL;
const baseURL = externalBaseURL || `http://localhost:${PORT}`;

const width = (w: number, h: number) => ({
  ...devices['Desktop Chrome'],
  viewport: { width: w, height: h },
  deviceScaleFactor: 1,
});

export default defineConfig({
  testDir: './tests',
  testMatch: ['e2e/**/*.spec.ts', 'visual/**/*.spec.ts'],
  globalSetup: './tests/global-setup.ts',
  globalTeardown: './tests/global-teardown.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? 'github' : [['list'], ['html', { open: 'never' }]],
  timeout: 90_000,
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    },
  },
  use: {
    baseURL,
    trace: 'retain-on-failure',
    reducedMotion: 'reduce',
    locale: 'en-AE',
    timezoneId: 'Asia/Dubai',
  },
  projects: [
    { name: 'w375', use: width(375, 812) },
    { name: 'w768', use: width(768, 1024) },
    { name: 'w1440', use: width(1440, 900) },
  ],
  // When TEST_BASE_URL points at a running deployment, don't start a local server.
  webServer: externalBaseURL
    ? undefined
    : {
        command: `npm run build && npm run start -- -p ${PORT}`,
        url: baseURL,
        // Never silently reuse whatever is on the port; opt in with TEST_REUSE_SERVER=1.
        reuseExistingServer: process.env.TEST_REUSE_SERVER === '1',
        timeout: 240_000,
      },
});
