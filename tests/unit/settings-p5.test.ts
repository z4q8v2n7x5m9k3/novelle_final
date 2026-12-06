import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@/lib/settings/defaults';
import {
  addressLines,
  compactAddress,
  formatTime,
  hoursLines,
  hoursSentence,
  mapHref,
  openHoursSummary,
  shortAddress,
  telHref,
  whatsappUrl,
  withWhatsapp,
} from '@/lib/settings/format';
import { SEO_KEYS, SETTINGS_KEYS, SITE_KEYS, parseSettingsSave, settingsSchemas } from '@/lib/validation/settings';

const S = DEFAULT_SETTINGS;
const item = (key: string, value: unknown) => ({ key, value, expectedUpdatedAt: '2026-01-01T00:00:00Z' });

describe('settings schemas (P5)', () => {
  it('every default value validates against its schema', () => {
    for (const key of SETTINGS_KEYS) expect(settingsSchemas[key].safeParse(S[key]).success, key).toBe(true);
  });
  it('editor keys are exactly seo.*; site keys are the rest', () => {
    expect(SEO_KEYS.every((k) => k.startsWith('seo.'))).toBe(true);
    expect([...SEO_KEYS, ...SITE_KEYS].sort()).toEqual([...SETTINGS_KEYS].sort());
  });
  it('hours: seven days in order, opens before closes, closed days drop their times', () => {
    const hours = settingsSchemas['contact.hours'];
    expect(hours.safeParse(S['contact.hours'].slice(0, 6)).success).toBe(false);
    expect(hours.safeParse([...S['contact.hours']].reverse()).success).toBe(false);
    const bad = S['contact.hours'].map((d) => (d.day === 'monday' ? { ...d, opens: '18:00', closes: '09:00' } : d));
    expect(hours.safeParse(bad).success).toBe(false);
    const closedWithTimes = S['contact.hours'].map((d) => (d.day === 'monday' ? { ...d, closed: true } : d));
    expect(hours.parse(closedWithTimes)[0]).toEqual({ day: 'monday', closed: true, opens: null, closes: null });
  });
  it('title template needs %s exactly once; whatsapp is digits only; email must be valid', () => {
    expect(settingsSchemas['seo.title_template'].safeParse('%s | Al Novelle').success).toBe(true);
    expect(settingsSchemas['seo.title_template'].safeParse('Al Novelle').success).toBe(false);
    expect(settingsSchemas['seo.title_template'].safeParse('%s %s').success).toBe(false);
    expect(settingsSchemas['contact.whatsapp'].safeParse('+971 50').success).toBe(false);
    expect(settingsSchemas['contact.email'].safeParse('nope').success).toBe(false);
  });
  it('social links: blank becomes null, non-http rejected', () => {
    const parsed = settingsSchemas['social.links'].parse({ ...S['social.links'], instagram: '' });
    expect(parsed.instagram).toBeNull();
    expect(settingsSchemas['social.links'].safeParse({ ...S['social.links'], facebook: 'javascript:alert(1)' }).success).toBe(false);
  });
  it('page SEO: blank fields allowed (fallback), OG image needs alt text', () => {
    expect(settingsSchemas['seo.page.home'].parse({ title: '', description: '' })).toEqual({ title: '', description: '', ogImage: null, index: true });
    expect(settingsSchemas['seo.page.home'].safeParse({ title: '', description: '', ogImage: { url: '/a.png', alt: '' } }).success).toBe(false);
  });
});

describe('parseSettingsSave', () => {
  it('returns parsed values for allowed keys', () => {
    const r = parseSettingsSave([item('contact.phone', ' +971 50 000 0000 ')], SITE_KEYS);
    expect(r).toEqual({ ok: true, items: [item('contact.phone', '+971 50 000 0000')] });
  });
  it('flags keys outside the allowed set as forbidden (editor saving contact details)', () => {
    expect(parseSettingsSave([item('contact.phone', '+971 50 000 0000')], SEO_KEYS)).toMatchObject({ ok: false, forbidden: 'contact.phone' });
  });
  it('unknown and duplicate keys are rejected', () => {
    expect(parseSettingsSave([item('nope', 1)], SITE_KEYS)).toMatchObject({ ok: false, fieldErrors: { nope: 'Unknown setting' } });
    expect(parseSettingsSave([item('brand.name', 'A'), item('brand.name', 'B')], SITE_KEYS)).toMatchObject({ ok: false });
  });
  it('field errors are keyed by setting and path', () => {
    const hours = S['contact.hours'].map((d, i) => (i === 2 ? { ...d, closes: '08:00' } : d));
    const r = parseSettingsSave([item('contact.hours', hours), item('contact.email', 'x')], SITE_KEYS);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.fieldErrors).sort()).toEqual(['contact.email', 'contact.hours.2.closes']);
  });
});

describe('display helpers keep the pre-P5 text with default settings', () => {
  it('hours', () => {
    expect(formatTime('09:00')).toBe('9:00 AM');
    expect(formatTime('12:30')).toBe('12:30 PM');
    expect(formatTime('00:00')).toBe('12:00 AM');
    expect(hoursLines(S['contact.hours'])).toEqual([
      { days: 'Monday – Saturday', time: '9:00 AM – 6:00 PM', closed: false },
      { days: 'Sunday', time: 'Closed', closed: true },
    ]);
    expect(openHoursSummary(S['contact.hours'])).toBe('Monday – Saturday · 9:00 AM – 6:00 PM');
    expect(hoursSentence(S['contact.hours'])).toBe('Monday to Saturday, 9:00 AM to 6:00 PM (Closed on Sundays)');
  });
  it('address', () => {
    expect(addressLines(S['contact.address'])).toEqual(['Unit 1001, LAVG Building,', 'Al Zahiyah (16), Abu Dhabi, UAE']);
    expect(shortAddress(S['contact.address'])).toBe('Unit 1001, LAVG Building, Al Zahiyah (16)');
    expect(compactAddress(S['contact.address'])).toBe('Unit 1001, LAVG Bldg, Abu Dhabi');
    expect(mapHref({ mapUrl: null, address: 'A B' })).toBe('https://maps.google.com/?q=A%20B');
  });
  it('links', () => {
    expect(telHref('+971 50 762 9543')).toBe('tel:+971507629543');
    expect(whatsappUrl('971507629543', 'Hello Al Novelle')).toBe('https://wa.me/971507629543?text=Hello%20Al%20Novelle');
    expect(withWhatsapp('https://wa.me/971507629543?text=Hi', '971500000000')).toBe('https://wa.me/971500000000?text=Hi');
  });
});
