import type { Metadata } from 'next';
import { ComingSoon } from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/auth/session';

export const metadata: Metadata = { title: 'Categories & Tags' };

export default async function Page() {
  await requireAdminPage();
  return <ComingSoon title="Categories & Tags" description="Organise blog articles." detail="Category and tag management arrives in the next step of this build." />;
}
