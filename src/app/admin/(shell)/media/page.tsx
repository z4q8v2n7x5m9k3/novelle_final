import type { Metadata } from 'next';
import { ComingSoon } from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/auth/session';

export const metadata: Metadata = { title: 'Media' };

export default async function Page() {
  await requireAdminPage();
  return <ComingSoon title="Media" description="Upload and reuse images." detail="The media library with automatic WebP conversion and alt text arrives in the next step of this build." />;
}
