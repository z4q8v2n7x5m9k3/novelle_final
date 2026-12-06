import type { Metadata } from 'next';
import { safeNextPath } from '@/lib/auth/redirect';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Sign in' };

const NOTICES: Record<string, string> = {
  'signed-out': 'You have been signed out.',
  'link-invalid': 'That link is invalid or has expired. Request a new one below or sign in.',
  'password-updated': 'Your password has been updated. Please sign in.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const nextParam = typeof params.next === 'string' ? params.next : undefined;
  const noticeKey = typeof params.notice === 'string' ? params.notice : undefined;
  return (
    <>
      <div className="adm-auth-head">
        <h1>Sign in</h1>
        <p className="adm-muted">Staff access to the Al Novelle website.</p>
      </div>
      <LoginForm next={safeNextPath(nextParam)} notice={noticeKey ? NOTICES[noticeKey] : undefined} />
    </>
  );
}
