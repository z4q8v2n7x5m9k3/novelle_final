import { cleanupBlogFixtures } from './e2e/support/blog';
import { clearState, deleteE2EUsers, missingServiceRole, serviceClient } from './e2e/support/e2e-users';

export default async function globalTeardown() {
  clearState();
  if (missingServiceRole()) return;
  await cleanupBlogFixtures(); // every e2e post, term and media leftover, before the users go
  await deleteE2EUsers(serviceClient());
}
