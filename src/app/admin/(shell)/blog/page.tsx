import type { Metadata } from 'next';
import { ComingSoon } from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/auth/session';

export const metadata: Metadata = { title: 'Blog' };

export default async function Page() {
  await requireAdminPage();
  return <ComingSoon title="Blog" description="Write, schedule and publish articles." detail="The blog editor with drafts, scheduling, SEO fields and featured images arrives in the next step of this build." />;
}
