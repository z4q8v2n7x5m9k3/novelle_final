import type { Metadata } from 'next';
import { ComingSoon } from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/auth/session';

export const metadata: Metadata = { title: 'SEO Settings' };

export default async function Page() {
  await requireAdminPage();
  return <ComingSoon title="SEO Settings" description="Default titles, descriptions and social images." detail="Site-wide SEO defaults arrive later in this build." />;
}
