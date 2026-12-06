import type { Metadata } from 'next';
import { ComingSoon } from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/auth/session';

export const metadata: Metadata = { title: 'Site Settings' };

export default async function Page() {
  await requireAdminPage();
  return <ComingSoon title="Site Settings" description="Contact details, social links and business information." detail="Site settings arrive later in this build." />;
}
