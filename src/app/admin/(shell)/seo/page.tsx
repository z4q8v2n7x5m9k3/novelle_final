import type { Metadata } from 'next';
import { Alert, PageHeader } from '@/components/admin/ui';
import { SeoSettingsEditor } from '@/components/admin/settings/SeoSettingsEditor';
import { requireAdminPage } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { SettingsError, loadSettings } from '@/lib/admin/settings';
import { getSiteSettings } from '@/lib/data/public';
import { siteUrl } from '@/lib/seo/post';
import { SEO_KEYS } from '@/lib/validation/settings';

export const metadata: Metadata = { title: 'SEO Settings' };

/** Admins and content editors (S-01..S-03). */
export default async function Page() {
  const { session } = await requireAdminPage(STAFF);
  let initial: Awaited<ReturnType<typeof loadSettings>> | null = null;
  let loadError: string | null = null;
  try {
    initial = await loadSettings(session.supabase, SEO_KEYS);
  } catch (err) {
    if (!(err instanceof SettingsError)) throw err;
    loadError = err.message;
  }
  const brand = (await getSiteSettings())['brand.name'];
  return (
    <>
      <PageHeader
        title="SEO Settings"
        description="How the main pages appear in Google and when shared on social media. Articles and courses have their own SEO fields in their editors."
      />
      {loadError || !initial ? (
        <Alert tone="error">{loadError ?? 'Could not load settings.'}</Alert>
      ) : (
        <SeoSettingsEditor initial={initial as Parameters<typeof SeoSettingsEditor>[0]['initial']} siteUrl={siteUrl()} brand={brand} />
      )}
    </>
  );
}
