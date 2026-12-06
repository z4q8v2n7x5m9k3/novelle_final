import type { Metadata } from 'next';
import { Alert, PageHeader } from '@/components/admin/ui';
import { MediaLibrary } from '@/components/admin/media';
import { requireAdminPage } from '@/lib/auth/session';
import { MediaError, listMedia } from '@/lib/admin/media';

export const metadata: Metadata = { title: 'Media' };

export default async function MediaPage() {
  const { session } = await requireAdminPage();
  let initial: Awaited<ReturnType<typeof listMedia>> | null = null;
  let loadError: string | null = null;
  try {
    initial = await listMedia(session.supabase, {});
  } catch (err) {
    if (!(err instanceof MediaError)) throw err;
    loadError = err.message;
  }
  return (
    <>
      <PageHeader title="Media" description="Upload images once and reuse them anywhere. Every image needs alt text." />
      {loadError || !initial ? <Alert tone="error">{loadError ?? 'Could not load the media library.'}</Alert> : <MediaLibrary initial={initial} />}
    </>
  );
}
