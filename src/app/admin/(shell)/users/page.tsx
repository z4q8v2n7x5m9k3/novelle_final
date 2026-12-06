import type { Metadata } from 'next';
import { Alert, PageHeader } from '@/components/admin/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { ADMIN_ONLY } from '@/lib/auth/roles';
import { listStaff, UserAdminError, type StaffMember } from '@/lib/admin/users';
import { UsersManager } from './UsersManager';

export const metadata: Metadata = { title: 'Users' };

export default async function UsersPage() {
  const { profile } = await requireAdminPage(ADMIN_ONLY);
  let users: StaffMember[] = [];
  let loadError: string | null = null;
  try {
    users = await listStaff();
  } catch (err) {
    if (!(err instanceof UserAdminError)) throw err;
    loadError = err.message;
  }

  return (
    <>
      <PageHeader title="Users" description="Who can sign in to the admin, and what they can do." />
      {loadError ? <Alert tone="error">{loadError}</Alert> : <UsersManager initialUsers={users} currentUserId={profile.id} />}
    </>
  );
}
