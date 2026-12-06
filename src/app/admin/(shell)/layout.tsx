import { AdminShell } from '@/components/admin/AdminShell';
import { LogoutButton } from '@/components/admin/LogoutButton';
import { MfaBanner } from '@/components/admin/MfaBanner';
import { Badge } from '@/components/admin/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { ROLE_LABELS } from '@/lib/auth/roles';

function initials(name: string): string {
  const parts = name.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'A';
}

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
          <span className="adm-avatar adm-avatar--empty adm-avatar--sm" aria-hidden="true">
            {initials(displayName)}
          </span>
          <span className="adm-topbar-id">
            <span className="adm-topbar-name">{displayName}</span>
            <Badge tone={profile.role === 'admin' ? 'gold' : 'neutral'}>{ROLE_LABELS[profile.role]}</Badge>
          </span>
          <LogoutButton variant="ghost" />
        </div>
      }
    >
      {children}
    </AdminShell>
  );
}
