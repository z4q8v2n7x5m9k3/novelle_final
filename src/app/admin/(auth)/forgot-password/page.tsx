import type { Metadata } from 'next';
import { ForgotPasswordForm } from './ForgotPasswordForm';

export const metadata: Metadata = { title: 'Reset password' };

export default function ForgotPasswordPage() {
  return (
    <>
      <div className="adm-auth-head">
        <h1>Reset your password</h1>
        <p className="adm-muted">Enter the email you use to sign in. We will email you a reset link.</p>
      </div>
      <ForgotPasswordForm />
    </>
  );
}
