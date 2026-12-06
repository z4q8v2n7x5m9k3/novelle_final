import type { Metadata } from 'next';
import { Alert, PageHeader } from '@/components/admin/ui';
import { TaxonomyManager } from '@/components/admin/taxonomy/TaxonomyManager';
import { PeopleTabs } from '@/components/admin/taxonomy/PeopleTabs';
import { requireAdminPage } from '@/lib/auth/session';
import { TaxonomyError, listTaxonomy, type TaxonomyDto } from '@/lib/admin/taxonomy';

export const metadata: Metadata = { title: 'Authors' };

export default async function Page() {
  const { session } = await requireAdminPage();
  let items: TaxonomyDto[] = [];
  let loadError: string | null = null;
  try {
    items = await listTaxonomy(session.supabase, 'authors');
  } catch (err) {
    if (!(err instanceof TaxonomyError)) throw err;
    loadError = err.message;
  }
  return (
    <>
      <PageHeader title="Authors" description="Who wrote each article. Shown on the public article page." />
      <PeopleTabs current="authors" />
      {loadError ? <Alert tone="error">{loadError}</Alert> : <TaxonomyManager kind="authors" initialItems={items} />}
    </>
  );
}
