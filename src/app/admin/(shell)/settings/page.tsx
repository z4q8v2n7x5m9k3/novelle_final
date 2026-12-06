import type { Metadata } from 'next';
import { Alert, PageHeader } from '@/components/admin/ui';
import { SiteSettingsEditor } from '@/components/admin/settings/SiteSettingsEditor';
import { requireAdminPage } from '@/lib/auth/session';
import { ADMIN_ONLY } from '@/lib/auth/roles';
import { SettingsError, loadSettings } from '@/lib/admin/settings';
import { SITE_KEYS } from '@/lib/validation/settings';

export const metadata: Metadata = { title: 'Site Settings' };

/** Admin only (P5): content editors get the 403 page from requireAdminPage. */
export default async function Page() {
  const { session } = await requireAdminPage(ADMIN_ONLY);
  let initial: Awaited<ReturnType<typeof loadSettings>> | null = null;
  let loadError: string | null = null;
  try {
    initial = await loadSettings(session.supabase, SITE_KEYS);
  } catch (err) {
    if (!(err instanceof SettingsError)) throw err;
    loadError = err.message;
  }
  return (
    <>
      <PageHeader title="Site Settings" description="Contact details, opening hours, social links, business information and homepage content." />
      {loadError || !initial ? (
        <Alert tone="error">{loadError ?? 'Could not load settings.'}</Alert>
      ) : (
        <SiteSettingsEditor initial={initial as Parameters<typeof SiteSettingsEditor>[0]['initial']} />
      )}
    </>
  );
}
