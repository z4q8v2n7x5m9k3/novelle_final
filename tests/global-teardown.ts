import { cleanupBlogFixtures } from './e2e/support/blog';
import { cleanupCourseFixtures, finishSwap } from './e2e/support/courses';
import { clearState, deleteE2EUsers, missingServiceRole, serviceClient } from './e2e/support/e2e-users';

export default async function globalTeardown() {
  clearState();
  if (missingServiceRole()) return;
  await cleanupBlogFixtures(); // every e2e post, term and media leftover, before the users go
  await cleanupCourseFixtures(); // every e2e course and trainer (frees the slot first)
  try {
    await finishSwap(); // puts back a real course the lifecycle test swapped out, exactly; throws loudly if it can't
  } finally {
    await deleteE2EUsers(serviceClient());
  }
}
