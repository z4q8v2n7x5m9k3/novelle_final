import { cleanupBlogFixtures } from './e2e/support/blog';
import { cleanupCourseFixtures, finishSwap } from './e2e/support/courses';
import { clearState, deleteE2EUsers, missingServiceRole, serviceClient } from './e2e/support/e2e-users';
import { assertLiveDataUnchanged, restoreSettings } from './e2e/support/live-data';

/** Every step runs even when an earlier one fails; then the first failure is thrown. */
export default async function globalTeardown() {
  clearState();
  if (missingServiceRole()) return;
  const steps = [
    cleanupBlogFixtures, // every e2e post, term and media leftover, before the users go
    cleanupCourseFixtures, // every e2e course and trainer (frees the slot first)
    restoreSettings, // settings saved by test accounts, exactly as they were
    finishSwap, // puts back a real course the lifecycle test swapped out, exactly
    () => deleteE2EUsers(serviceClient()),
    assertLiveDataUnchanged, // D-06: live data must be identical to the pre-run snapshot
  ];
  const errors: unknown[] = [];
  for (const step of steps) {
    try {
      await step();
    } catch (e) {
      errors.push(e);
    }
  }
  if (errors.length > 0) throw errors.length === 1 ? errors[0] : new AggregateError(errors, errors.map(String).join('\n'));
}
