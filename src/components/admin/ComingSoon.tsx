import { EmptyState, PageHeader } from '@/components/admin/ui';

/** Placeholder for modules delivered later in this build (P2 admin shell). */
export function ComingSoon({ title, description, detail }: { title: string; description: string; detail: string }) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <EmptyState title="Coming in this build" description={detail} />
    </>
  );
}
