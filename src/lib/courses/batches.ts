import { DUBAI_OFFSET_MINUTES } from '@/lib/time/dubai';

/**
 * Batch schedules (C-04). Dates are calendar days in Abu Dhabi (Asia/Dubai, UTC+4 all year).
 * A batch is past once its last day (end date, or the start date when there is no end date) is
 * before today in Dubai. Past batches are flagged in the admin and hidden on the public page.
 */

export type BatchLike = { start_date: string; end_date: string | null; position?: number };

/** Today's date "YYYY-MM-DD" on the Dubai calendar. */
export function dubaiToday(now: number = Date.now()): string {
  return new Date(now + DUBAI_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

export function isPastBatch(batch: BatchLike, today: string = dubaiToday()): boolean {
  return (batch.end_date || batch.start_date) < today;
}

/** Start date order, then saved position (stable for same-day batches). */
export function sortBatches<T extends BatchLike>(batches: readonly T[]): T[] {
  return [...batches].sort((a, b) => a.start_date.localeCompare(b.start_date) || (a.position ?? 0) - (b.position ?? 0));
}

/** What the public page shows: batches not yet finished, earliest first. */
export function upcomingBatches<T extends BatchLike>(batches: readonly T[], today: string = dubaiToday()): T[] {
  return sortBatches(batches.filter((b) => !isPastBatch(b, today)));
}

/** The next batch that has not started yet, else the one running now, else null. */
export function nextBatch<T extends BatchLike>(batches: readonly T[], today: string = dubaiToday()): T | null {
  const upcoming = upcomingBatches(batches, today);
  return upcoming.find((b) => b.start_date >= today) ?? upcoming[0] ?? null;
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** "1 March 2027" for a "YYYY-MM-DD" calendar date (no timezone shift: it is already a Dubai day). */
export function formatBatchDate(date: string, style: 'long' | 'short' = 'long'): string {
  const t = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(t)) return date;
  return (style === 'long' ? dayFormat : shortFormat).format(t);
}

/** "1 March 2027 – 30 April 2027", or the start date alone. */
export function formatBatchRange(batch: BatchLike, style: 'long' | 'short' = 'long'): string {
  if (!batch.end_date || batch.end_date === batch.start_date) return formatBatchDate(batch.start_date, style);
  return `${formatBatchDate(batch.start_date, style)} – ${formatBatchDate(batch.end_date, style)}`;
}
