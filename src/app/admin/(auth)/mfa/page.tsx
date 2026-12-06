import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LogoutButton } from '@/components/admin/LogoutButton';
import { mfaRequired, requireSignedIn } from '@/lib/auth/session';
import { safeNextPath } from '@/lib/auth/redirect';
import { MfaForm } from './MfaForm';

export const metadata: Metadata = { title: 'Two-step verification' };

export default async function MfaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireSignedIn();
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === 'string' ? params.next : undefined);
  if (!mfaRequired(session)) redirect(next);

  return (
    <>
      <div className="adm-auth-head">
        <h1>Two-step verification</h1>
        <p className="adm-muted">Open your authenticator app and enter the code for Al Novelle.</p>
      </div>
      <MfaForm next={next} />
      <div className="adm-auth-links">
        <span className="adm-muted">Lost your phone? Ask another admin to reset your two-step verification.</span>
        <LogoutButton variant="ghost" />
      </div>
    </>
  );
}
