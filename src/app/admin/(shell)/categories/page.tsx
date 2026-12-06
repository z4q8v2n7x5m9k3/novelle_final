import type { Metadata } from 'next';
import { Alert, PageHeader } from '@/components/admin/ui';
import { TaxonomyManager } from '@/components/admin/taxonomy/TaxonomyManager';
import { TaxonomyTabs } from '@/components/admin/taxonomy/TaxonomyTabs';
import { requireAdminPage } from '@/lib/auth/session';
import { TaxonomyError, listTaxonomy, type TaxonomyDto } from '@/lib/admin/taxonomy';

export const metadata: Metadata = { title: 'Categories' };

export default async function Page() {
  const { session } = await requireAdminPage();
  let items: TaxonomyDto[] = [];
  let loadError: string | null = null;
  try {
    items = await listTaxonomy(session.supabase, 'categories');
  } catch (err) {
    if (!(err instanceof TaxonomyError)) throw err;
    loadError = err.message;
  }
  return (
    <>
      <PageHeader title="Categories" description="Group articles by topic. One article can be in several categories." />
      <TaxonomyTabs current="categories" />
      {loadError ? <Alert tone="error">{loadError}</Alert> : <TaxonomyManager kind="categories" initialItems={items} />}
    </>
  );
}
