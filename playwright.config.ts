import { defineConfig, devices } from '@playwright/test';

// TEST_PORT lets the suite run when 3000 is taken by another local app.
const PORT = Number(process.env.TEST_PORT || 3000);
const externalBaseURL = process.env.TEST_BASE_URL;
const baseURL = externalBaseURL || `http://localhost:${PORT}`;
// P5: the main server runs as Vercel production (indexable); a second server on the same build
// runs as a preview deployment (noindex) and sends enquiry emails to a local mock of Resend.
const PREVIEW_PORT = PORT + 1;
const MOCK_RESEND_PORT = PORT + 2;
process.env.PREVIEW_BASE_URL ??= `http://localhost:${PREVIEW_PORT}`;
process.env.MOCK_RESEND_URL ??= `http://127.0.0.1:${MOCK_RESEND_PORT}`;

const width = (w: number, h: number) => ({
  ...devices['Desktop Chrome'],
  viewport: { width: w, height: h },
  deviceScaleFactor: 1,
});

// Blog CMS suites change /blog and the home page, so they must not overlap the visual baseline.
const BLOG_CMS = ['e2e/blog.spec.ts', 'e2e/blog-api.spec.ts', 'e2e/blog-screenshots.spec.ts'];
const COURSE_CMS = ['e2e/course-api.spec.ts', 'e2e/courses.spec.ts', 'e2e/course-screenshots.spec.ts'];
// P5: change site settings, create posts and send enquiries, so they also run after the visual baseline.
const P5 = ['e2e/seo.spec.ts', 'e2e/settings.spec.ts', 'e2e/enquiry.spec.ts', 'e2e/settings-screenshots.spec.ts', 'e2e/security.spec.ts'];
const CMS = [...BLOG_CMS, ...COURSE_CMS, ...P5];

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
    { name: 'w375', use: width(375, 812), testIgnore: CMS },
    { name: 'w768', use: width(768, 1024), testIgnore: CMS },
    { name: 'w1440', use: width(1440, 900), testIgnore: CMS },
    // Publishes and deletes real (throwaway) posts, so it runs after every visual snapshot.
    { name: 'blog-cms', use: width(1440, 900), testMatch: BLOG_CMS, dependencies: ['w375', 'w768', 'w1440'] },
    { name: 'course-api', use: width(1440, 900), testMatch: ['e2e/course-api.spec.ts'], dependencies: ['w375', 'w768', 'w1440'] },
    { name: 'course-ui', use: width(1440, 900), testMatch: ['e2e/courses.spec.ts', 'e2e/course-screenshots.spec.ts'], dependencies: ['course-api'] },
    { name: 'seo-settings', use: width(1440, 900), testMatch: P5, dependencies: ['w375', 'w768', 'w1440'] },
  ],
  // When TEST_BASE_URL points at a running deployment, don't start a local server.
  webServer: externalBaseURL
    ? undefined
    : [
        {
          command: `npm run build && npm run start -- -p ${PORT}`,
          url: baseURL,
          // Never silently reuse whatever is on the port; opt in with TEST_REUSE_SERVER=1.
          reuseExistingServer: process.env.TEST_REUSE_SERVER === '1',
          timeout: 240_000,
          env: { VERCEL_ENV: 'production' },
        },
        {
          command: `node tests/support/mock-resend.mjs ${MOCK_RESEND_PORT}`,
          url: `${process.env.MOCK_RESEND_URL}/__health`,
          reuseExistingServer: process.env.TEST_REUSE_SERVER === '1',
          timeout: 30_000,
        },
        {
          command: `node tests/support/start-after.mjs ${baseURL}/robots.txt ${PREVIEW_PORT}`,
          url: `${process.env.PREVIEW_BASE_URL}/robots.txt`,
          reuseExistingServer: process.env.TEST_REUSE_SERVER === '1',
          timeout: 300_000,
          env: {
            VERCEL_ENV: 'preview',
            // Dummy key: emails go to the local mock, never to Resend.
            RESEND_API_KEY: 're_e2e_dummy_key',
            RESEND_API_URL: process.env.MOCK_RESEND_URL!,
            ENQUIRY_TO_EMAIL: 'delivered@resend.dev',
            ENQUIRY_FROM_EMAIL: '',
          },
        },
      ],
});
