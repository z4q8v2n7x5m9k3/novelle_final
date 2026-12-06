import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { mfaRequired, requireSignedIn } from '@/lib/auth/session';
import { ResetPasswordForm } from './ResetPasswordForm';

export const metadata: Metadata = { title: 'Choose a new password' };

export default async function ResetPasswordPage() {
  const session = await requireSignedIn();
  if (mfaRequired(session)) redirect('/admin/mfa?next=%2Fadmin%2Freset-password');
  return (
    <>
      <div className="adm-auth-head">
        <h1>Choose a new password</h1>
        <p className="adm-muted">Signed in as {session.user.email}.</p>
      </div>
      <ResetPasswordForm />
    </>
  );
}
