import type { Metadata } from 'next';
import { ComingSoon } from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/auth/session';

export const metadata: Metadata = { title: 'Authors & Trainers' };

export default async function Page() {
  await requireAdminPage();
  return <ComingSoon title="Authors & Trainers" description="Profiles shown on articles and courses." detail="Author and trainer profiles arrive later in this build." />;
}
