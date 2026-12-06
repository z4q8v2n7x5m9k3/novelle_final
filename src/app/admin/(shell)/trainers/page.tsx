import type { Metadata } from 'next';
import { Alert, PageHeader } from '@/components/admin/ui';
import { PeopleTabs } from '@/components/admin/taxonomy/PeopleTabs';
import { TrainersManager } from '@/components/admin/trainers/TrainersManager';
import { requireAdminPage } from '@/lib/auth/session';
import { TrainerError, listTrainers, type TrainerDto } from '@/lib/admin/trainers';

export const metadata: Metadata = { title: 'Trainers' };

export default async function Page() {
  const { session } = await requireAdminPage();
  let items: TrainerDto[] = [];
  let loadError: string | null = null;
  try {
    items = await listTrainers(session.supabase);
  } catch (err) {
    if (!(err instanceof TrainerError)) throw err;
    loadError = err.message;
  }
  return (
    <>
      <PageHeader title="Trainers" description="Who teaches each course. Shown on the public course pages." />
      <PeopleTabs current="trainers" />
      {loadError ? <Alert tone="error">{loadError}</Alert> : <TrainersManager initialItems={items} />}
    </>
  );
}
