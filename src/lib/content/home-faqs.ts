import { hoursSentence, type PublicSettings } from '@/lib/settings/format';

/**
 * The homepage FAQ (components/FAQs.tsx). One source for the visible questions and the
 * homepage FAQPage JSON-LD, so the markup always matches what visitors see (S-10). Contact
 * details and hours come from site settings; with the defaults the text is unchanged.
 */
export type HomeFaq = { q: string; a: string };

export function homeFaqs(s: Pick<PublicSettings, 'address' | 'phone' | 'email' | 'hours'>): HomeFaq[] {
  const address = s.address.trim().replace(/\.$/, '');
  return [
    {
      q: 'Where is Al Novelle located?',
      a: `Al Novelle is located at ${address}.`,
    },
    {
      q: 'What types of courses does Al Novelle offer?',
      a: 'Al Novelle offers approved training across Chemical Peels, Microneedling, Dermaplaning, Laser Hair Reduction, Body Contouring, Massage Therapy, Beauty Therapy, Skincare Science, and related aesthetic disciplines.',
    },
    {
      q: 'What accreditations does Al Novelle hold?',
      a: 'Al Novelle is a CIBTAC Accredited Centre and NCLC Certified (USA). Practical training collaborations are held with partner clinical facilities in Abu Dhabi.',
    },
    {
      q: 'How can I enquire about admissions or fees?',
      a: `You can reach our admissions desk on WhatsApp or by phone at ${s.phone}, or by emailing ${s.email}.`,
    },
    {
      q: 'Are the courses hands-on and practical?',
      a: 'Yes. Al Novelle focuses on supervised practical learning in dedicated clinical workstations, supported by rigorous underpinning skin science and hygiene protocols.',
    },
    {
      q: 'What are your academy opening hours?',
      a: `Our current operating schedule is ${hoursSentence(s.hours)}. Please contact admissions to confirm specific workshop and intake schedules.`,
    },
  ];
}

