import crypto from 'node:crypto';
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
  await deleteE2EUsers(db);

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
    return { id: data.user.id, email, password: pw, role };
  };

  const state: E2EState = {
    admin: await make('admin', 'admin'),
    editor: await make('editor', 'content_editor'),
    mfa: await make('mfa', 'admin'),
    reset: await make('reset', 'content_editor'),
  };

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

  writeState(state);
}
