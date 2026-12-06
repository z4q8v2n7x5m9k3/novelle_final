import type { Metadata } from 'next';
import { ComingSoon } from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/auth/session';

export const metadata: Metadata = { title: 'Courses' };

export default async function Page() {
  await requireAdminPage();
  return <ComingSoon title="Courses" description="Manage the course catalogue (up to 16 published)." detail="Course editing with modules, FAQs, batches and trainers arrives later in this build." />;
}
