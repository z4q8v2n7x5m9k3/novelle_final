/**
 * Asia/Dubai has been UTC+4 all year, with no daylight saving, since 1920. Staff enter dates in
 * Dubai time; the database stores UTC (B-05). A fixed offset keeps this exact and testable.
 */
export const DUBAI_OFFSET_MINUTES = 4 * 60;
export const DUBAI_LABEL = 'Dubai time (GST, UTC+4)';

const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** "2026-12-06T10:30" (Dubai wall clock, as from <input type="datetime-local">) -> UTC ISO string. */
export function dubaiLocalToUtcIso(local: string): string | null {
  const m = LOCAL_PATTERN.exec(local.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const utcMs = Date.UTC(y, mo - 1, d, h, mi) - DUBAI_OFFSET_MINUTES * 60_000;
  const check = new Date(utcMs + DUBAI_OFFSET_MINUTES * 60_000);
  if (check.getUTCDate() !== d || check.getUTCMonth() !== mo - 1) return null; // e.g. 31 Feb
  return new Date(utcMs).toISOString();
}

/** UTC ISO string -> "YYYY-MM-DDTHH:mm" on the Dubai wall clock (for datetime-local inputs). */
export function utcIsoToDubaiLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return new Date(t + DUBAI_OFFSET_MINUTES * 60_000).toISOString().slice(0, 16);
}

/** Dubai calendar date "YYYY-MM-DD" of a UTC instant. */
export function dubaiDate(iso: string | null | undefined): string {
  return utcIsoToDubaiLocal(iso).slice(0, 10);
}
