import { clearState, deleteE2EUsers, missingServiceRole, serviceClient } from './e2e/support/e2e-users';

export default async function globalTeardown() {
  clearState();
  if (missingServiceRole()) return;
  await deleteE2EUsers(serviceClient());
}
