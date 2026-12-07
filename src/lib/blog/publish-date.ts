import { dubaiLocalToUtcIso, utcIsoToDubaiLocal } from '@/lib/time/dubai';

export type PublishAction = 'draft' | 'publish' | 'schedule' | 'update' | 'unpublish';

/**
 * The publish date a save stores (B-05, B-11), as UTC.
 *  - draft / unpublish: the chosen date (kept for later), or none
 *  - publish: a chosen past date is kept (backdating); blank or future means now
 *  - schedule: the chosen date
 *  - update: the chosen date; blank keeps the saved one
 * `chosenLocal` is the Dubai wall-clock input. The input has no seconds, so an untouched one keeps
 * the saved instant exactly.
 */
export function publishedAtFor(action: PublishAction, chosenLocal: string, saved: string | null, now: number = Date.now()): string | null {
  const chosen = saved && chosenLocal === utcIsoToDubaiLocal(saved) ? saved : dubaiLocalToUtcIso(chosenLocal);
  const nowIso = new Date(now).toISOString();
  switch (action) {
    case 'draft':
    case 'unpublish':
    case 'schedule':
      return chosen;
    case 'publish':
      return chosen && Date.parse(chosen) <= now ? chosen : nowIso;
    case 'update':
      return chosen ?? saved ?? nowIso;
  }
}
