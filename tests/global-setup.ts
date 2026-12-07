import crypto from 'node:crypto';
import { cleanupBlogFixtures } from './e2e/support/blog';
import { cleanupCourseFixtures, prepareSwap } from './e2e/support/courses';
import { restoreSettings, snapshotLiveData } from './e2e/support/live-data';
import { generateSync } from 'otplib';
import {
  E2E_EMAIL_DOMAIN,
  E2E_EMAIL_PREFIX,
  anonClient,
  clearState,
  deleteE2EUsers,
  missingServiceRole,
  serviceClient,
  writeState,
  type E2EState,
  type E2EUser,
} from './e2e/support/e2e-users';


function password(): string {
  return `${crypto.randomBytes(15).toString('base64url')}a1`;
}

export default async function globalSetup() {
  clearState();
  const missing = missingServiceRole();
  if (missing) {
    process.stdout.write(`[auth e2e] user-backed tests will be skipped: ${missing}\n`);
    return;
  }
  const db = serviceClient();
  await restoreSettings(); // left changed by an aborted earlier run
  await cleanupBlogFixtures(); // leftovers of an aborted earlier run
  await cleanupCourseFixtures();
  // Restores a real course left unpublished by an aborted run, then snapshots the course the
  // publish-lifecycle test may swap out (only when all 16 slots are taken).
  await prepareSwap();
  await deleteE2EUsers(db);
  await snapshotLiveData(); // teardown fails the run unless live data is identical afterwards (D-06)

  const run = crypto.randomBytes(4).toString('hex');
  const make = async (label: string, role: E2EUser['role']): Promise<E2EUser> => {
    const email = `${E2E_EMAIL_PREFIX}${run}-${label}@${E2E_EMAIL_DOMAIN}`;
    const pw = password();
    const { data, error } = await db.auth.admin.createUser({
      email,
      password: pw,
      email_confirm: true,
      app_metadata: { role },
      user_metadata: { full_name: `E2E ${label}` },
    });
    if (error || !data.user) throw new Error(`createUser(${label}) failed: ${error?.message}`);
    // The profile trigger may run before Auth stores app_metadata, so set the role explicitly,
    // exactly as admin:create and the Users page do (DECISIONS #45).
    const { error: roleError } = await db.from('profiles').update({ role, full_name: `E2E ${label}` }).eq('id', data.user.id);
    if (roleError) throw new Error(`set role (${label}) failed: ${roleError.message}`);
    return { id: data.user.id, email, password: pw, role };
  };

  const state: Omit<E2EState, 'norole'> & Partial<E2EState> = {
    admin: await make('admin', 'admin'),
    editor: await make('editor', 'content_editor'),
    courseEditor: await make('course-editor', 'content_editor'),
    mfa: await make('mfa', 'admin'),
    reset: await make('reset', 'content_editor'),
    securityAdmin: await make('security', 'admin'),
  };

  // A bare auth user, as public sign-up would create it: no role in app_metadata, so no access.
  const pw = password();
  const email = `${E2E_EMAIL_PREFIX}${run}-norole@${E2E_EMAIL_DOMAIN}`;
  const { data: bare, error: bareError } = await db.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (bareError || !bare.user) throw new Error(`createUser(norole) failed: ${bareError?.message}`);
  state.norole = { id: bare.user.id, email, password: pw };

  // Enrol a verified TOTP factor for the MFA user, the same way the Account page does.
  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email: state.mfa.email, password: state.mfa.password });
  if (signInError) throw new Error(`MFA user sign-in failed: ${signInError.message}`);
  const { data: enrol, error: enrolError } = await client.auth.mfa.enroll({ factorType: 'totp', issuer: 'Al Novelle' });
  if (enrolError || !enrol) throw new Error(`MFA enrol failed: ${enrolError?.message}`);
  const { error: verifyError } = await client.auth.mfa.challengeAndVerify({
    factorId: enrol.id,
    code: generateSync({ secret: enrol.totp.secret }),
  });
  if (verifyError) throw new Error(`MFA verify failed: ${verifyError.message}`);
  await client.auth.signOut({ scope: 'local' });
  state.mfa.totpSecret = enrol.totp.secret;

  writeState(state as E2EState);
}
