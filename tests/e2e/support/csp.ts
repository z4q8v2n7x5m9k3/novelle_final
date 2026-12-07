import { expect, type BrowserContext } from '@playwright/test';

/** Collects every Content-Security-Policy violation the browser reports in a context (P6). */
export function watchCsp(context: BrowserContext): string[] {
  const violations: string[] = [];
  context.on('console', (msg) => {
    if (msg.type() === 'error' && /Content Security Policy/i.test(msg.text())) violations.push(`${msg.page()?.url()}: ${msg.text()}`);
  });
  return violations;
}

const watched = new Map<BrowserContext, string[]>();
export const watchContext = (context: BrowserContext) => watched.set(context, watchCsp(context));

/** Call in afterAll: no page opened by this worker's staff contexts broke the policy. */
export function expectNoCspViolations() {
  expect([...watched.values()].flat(), 'CSP violations').toEqual([]);
}
