import type { Metadata } from 'next';
import { Badge, Card, PageHeader } from '@/components/admin/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { ROLE_LABELS } from '@/lib/auth/roles';
import { formatDateTime } from '@/lib/admin/format';
import { NameForm, PasswordForm, TwoStepSection } from './AccountForms';

export const metadata: Metadata = { title: 'Account' };

export default async function AccountPage() {
  const { session, profile } = await requireAdminPage();
  const { data } = await session.supabase.auth.mfa.listFactors();
  const factors = (data?.totp ?? [])
    .filter((f) => f.status === 'verified')
    .map((f) => ({ id: f.id, name: f.friendly_name ?? 'Authenticator app', createdAt: formatDateTime(f.created_at) }));

  return (
    <>
      <PageHeader title="Account" description="Your name, password and two-step verification." />
      <Card title="Profile" labelledBy="adm-profile-title">
        <p className="adm-muted">
          {profile.email} · <Badge tone={profile.role === 'admin' ? 'gold' : 'neutral'}>{ROLE_LABELS[profile.role]}</Badge>
        </p>
        <NameForm fullName={profile.full_name ?? ''} />
      </Card>
      <Card title="Password" labelledBy="adm-password-title">
        <PasswordForm />
      </Card>
      <TwoStepSection factors={factors} aal2={session.currentLevel === 'aal2'} />
    </>
  );
}
