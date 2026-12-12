import type { DayHours, SettingsValues, WeekDay } from '@/lib/validation/settings';

/**
 * Display helpers for contact settings (P5). Pure, shared by server and client components, so a
 * settings change shows the same way in the footer, the contact page, the FAQ and JSON-LD. With
 * the default settings every helper reproduces the text the site showed before (visual parity).
 */

/** The subset of settings public client components need (passed down from the root layout). */
export type PublicSettings = {
  brandName: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  mapUrl: string | null;
  /** Address of the contact page map, or null to show no map. */
  mapEmbedUrl: string | null;
  hours: DayHours[];
  social: SettingsValues['social.links'];
};

export function toPublicSettings(s: SettingsValues): PublicSettings {
  return {
    brandName: s['brand.name'],
    phone: s['contact.phone'],
    whatsapp: s['contact.whatsapp'],
    email: s['contact.email'],
    address: s['contact.address'],
    mapUrl: s['contact.map_url'],
    mapEmbedUrl: mapEmbedUrl(s),
    hours: s['contact.hours'],
    social: s['social.links'],
  };
}

/** The map embed set in Settings, else one built from the confirmed coordinates, else none. */
export function mapEmbedUrl(s: Pick<SettingsValues, 'contact.map_embed_url' | 'business.info'>): string | null {
  if (s['contact.map_embed_url']) return s['contact.map_embed_url'];
  const { addressConfirmed, latitude, longitude } = s['business.info'];
  if (!addressConfirmed || latitude === null || longitude === null) return null;
  return `https://www.google.com/maps?q=${latitude},${longitude}&output=embed`;
}

/** wa.me link; `text` is URI-encoded (same encoding the hardcoded links used). */
export function whatsappUrl(number: string, text?: string): string {
  const digits = number.replace(/\D/g, '');
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}

/** Second contact number, shown under the main one (owner request; fixed, not a site setting). */
export const SECOND_PHONE = '+971 50 234 8625';

/** tel: link from a display number ("+971 50 762 9543" → "tel:+971507629543"). */
export function telHref(phone: string): string {
  const trimmed = phone.trim();
  return `tel:${trimmed.startsWith('+') ? '+' : ''}${trimmed.replace(/\D/g, '')}`;
}

const DAY_LABEL: Record<WeekDay, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

export function dayLabel(day: WeekDay): string {
  return DAY_LABEL[day];
}

/** "09:00" → "9:00 AM", "18:30" → "6:30 PM", "12:00" → "12:00 PM". */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
}

export type HoursGroup = { from: WeekDay; to: WeekDay; closed: boolean; opens: string | null; closes: string | null };

/** Consecutive days with the same hours, Monday first. */
export function groupHours(hours: DayHours[]): HoursGroup[] {
  const groups: HoursGroup[] = [];
  for (const d of hours) {
    const last = groups[groups.length - 1];
    if (last && last.closed === d.closed && last.opens === d.opens && last.closes === d.closes) {
      last.to = d.day;
    } else {
      groups.push({ from: d.day, to: d.day, closed: d.closed, opens: d.opens, closes: d.closes });
    }
  }
  return groups;
}

function daysText(g: HoursGroup, sep: string): string {
  return g.from === g.to ? dayLabel(g.from) : `${dayLabel(g.from)}${sep}${dayLabel(g.to)}`;
}

/** Footer / contact card lines: [{ days: "Monday – Saturday", time: "9:00 AM – 6:00 PM" }, { days: "Sunday", time: "Closed" }]. */
export function hoursLines(hours: DayHours[]): { days: string; time: string; closed: boolean }[] {
  return groupHours(hours).map((g) => ({
    days: daysText(g, ' – '),
    time: g.closed || !g.opens || !g.closes ? 'Closed' : `${formatTime(g.opens)} – ${formatTime(g.closes)}`,
    closed: g.closed,
  }));
}

/** One line for compact places: "Monday – Saturday · 9:00 AM – 6:00 PM" (open groups only). */
export function openHoursSummary(hours: DayHours[]): string {
  const open = hoursLines(hours).filter((l) => !l.closed);
  return open.length ? open.map((l) => `${l.days} · ${l.time}`).join(' | ') : 'By appointment';
}

/** FAQ sentence: "Monday to Saturday, 9:00 AM to 6:00 PM (Closed on Sundays)". */
export function hoursSentence(hours: DayHours[]): string {
  const groups = groupHours(hours);
  const open = groups
    .filter((g) => !g.closed && g.opens && g.closes)
    .map((g) => `${daysText(g, ' to ')}, ${formatTime(g.opens!)} to ${formatTime(g.closes!)}`);
  const closedDays = hours.filter((d) => d.closed).map((d) => `${dayLabel(d.day)}s`);
  const closed = closedDays.length ? ` (Closed on ${closedDays.length === 1 ? closedDays[0] : `${closedDays.slice(0, -1).join(', ')} and ${closedDays[closedDays.length - 1]}`})` : '';
  return open.length ? `${open.join('; ')}${closed}` : `By appointment only${closed}`;
}

/** "Unit 1001, LAVG Building, Al Zahiyah (16), Abu Dhabi, UAE" → ["Unit 1001, LAVG Building,", "Al Zahiyah (16), Abu Dhabi, UAE"]. */
export function addressLines(address: string): [string, string] {
  const parts = address.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length < 3) return [address.trim(), ''];
  return [`${parts.slice(0, 2).join(', ')},`, parts.slice(2).join(', ')];
}

/** The street part only: "Unit 1001, LAVG Building, Al Zahiyah (16)". */
export function shortAddress(address: string): string {
  const parts = address.split(',').map((p) => p.trim()).filter(Boolean);
  return parts.length > 3 ? parts.slice(0, 3).join(', ') : address.trim();
}

/** Google Maps search link when no map link is set. */
export function mapHref(s: Pick<PublicSettings, 'mapUrl' | 'address'>): string {
  return s.mapUrl || `https://maps.google.com/?q=${encodeURIComponent(s.address)}`;
}

/** Points an existing wa.me link (with its prefilled text) at the WhatsApp number from settings. */
export function withWhatsapp(url: string, number: string): string {
  return url.replace(/wa\.me\/\d+/, `wa.me/${number.replace(/\D/g, '')}`);
}

/** Compact one-liner for tight spaces: "Unit 1001, LAVG Bldg, Abu Dhabi" (unit, building, city). */
export function compactAddress(address: string): string {
  const parts = address.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length < 4) return address.trim();
  return [parts[0], parts[1].replace(/\bBuilding\b/, 'Bldg'), parts[parts.length - 2]].join(', ');
}
