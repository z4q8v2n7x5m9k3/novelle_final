import { AdminShell } from '@/components/admin/AdminShell';
import { LogoutButton } from '@/components/admin/LogoutButton';
import { MfaBanner } from '@/components/admin/MfaBanner';
import { Badge } from '@/components/admin/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { ROLE_LABELS } from '@/lib/auth/roles';

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const { profile, session } = await requireAdminPage();
  const displayName = profile.full_name || profile.email;
  const hasMfa = session.nextLevel === 'aal2';

  return (
    <AdminShell
      role={profile.role}
      banner={hasMfa ? undefined : <MfaBanner />}
      topbar={
        <div className="adm-topbar-user">
          <span className="adm-topbar-name">{displayName}</span>
          <Badge tone={profile.role === 'admin' ? 'gold' : 'neutral'}>{ROLE_LABELS[profile.role]}</Badge>
          <LogoutButton />
        </div>
      }
    >
      {children}
    </AdminShell>
  );
}
