import type { SeoPageKey, SettingsValues } from '@/lib/validation/settings';

/**
 * Defaults for every site setting: the values the site showed before settings moved to the
 * database (P5). Used to seed new keys and as the fallback when a row is missing or invalid, so
 * the public site never breaks on bad data. Pure data: safe on server and client.
 */

const STANDARD_DAY = { closed: false, opens: '09:00', closes: '18:00' } as const;

export const DEFAULT_SETTINGS: SettingsValues = {
  'brand.name': 'Al Novelle',
  'contact.phone': '+971 50 762 9543',
  'contact.whatsapp': '971507629543',
  'contact.email': 'hello@novelle.ae',
  'contact.address': 'Unit 1001, LAVG Building, Al Zahiyah (16), Abu Dhabi, UAE',
  'contact.map_url': 'https://maps.google.com/?q=LAVG+Building,Al+Zahiyah,Abu+Dhabi,UAE',
  'contact.map_embed_url':
    'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3630.732958742871!2d54.3725!3d24.4935!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3e5e6659c25f4b0f%3A0x6b1cfb1c1e0e5a9!2sAl%20Zahiyah%20-%20Abu%20Dhabi!5e0!3m2!1sen!2sae!4v1700000000000!5m2!1sen!2sae',
  'contact.hours': [
    { day: 'monday', ...STANDARD_DAY },
    { day: 'tuesday', ...STANDARD_DAY },
    { day: 'wednesday', ...STANDARD_DAY },
    { day: 'thursday', ...STANDARD_DAY },
    { day: 'friday', ...STANDARD_DAY },
    { day: 'saturday', ...STANDARD_DAY },
    { day: 'sunday', closed: true, opens: null, closes: null },
  ],
  'social.links': { instagram: null, facebook: null, linkedin: null, youtube: null, tiktok: null },
  'business.info': {
    legalName: 'Al Novelle Advanced Aesthetic Training LLC',
    tradeLicence: 'CN-6573432',
    streetAddress: 'Unit 1001, LAVG Building, Al Zahiyah (16)',
    addressLocality: 'Abu Dhabi',
    addressRegion: 'Abu Dhabi',
    postalCode: null,
    addressCountry: 'AE',
    logoUrl: '/icon.png',
    latitude: null,
    longitude: null,
    addressConfirmed: false,
  },
  'homepage.content': {
    hero: {
      tagline: 'ABU DHABI · UAE · EST. 2026',
      titleLine1: 'Build Your Future',
      titleLine2: 'in Aesthetic Education',
      description:
        'Abu Dhabi’s training academy for beauty therapy, clinical aesthetics, and laser technologies — delivering structured science, supervised practice, and professional confidence.',
      backgroundImage: '/academy-images/al-novelle-training-centre-interior.png',
    },
    bigStatement: { image: '/academy-images/laser-device-training.png' },
  },
  'seo.default_title': 'Al Novelle | Aesthetic Training Academy in Abu Dhabi',
  'seo.default_description':
    'Al Novelle is an aesthetic training academy in Abu Dhabi offering structured education in beauty therapy, clinical aesthetics, and laser technologies.',
  'seo.title_template': '%s | Al Novelle',
  'seo.default_og_image': { url: '/og/default.png', alt: 'Al Novelle, aesthetic training academy in Abu Dhabi' },
  'seo.page.home': { title: '', description: '', ogImage: null, index: true },
  'seo.page.about': { title: '', description: '', ogImage: null, index: true },
  'seo.page.courses': { title: '', description: '', ogImage: null, index: true },
  'seo.page.blog': { title: '', description: '', ogImage: null, index: true },
  'seo.page.gallery': { title: '', description: '', ogImage: null, index: true },
  'seo.page.contact': { title: '', description: '', ogImage: null, index: true },
};

/**
 * Code defaults for each static page when its SEO title/description is left blank. `absolute`
 * titles already contain the brand, so the title template is not applied to them (DECISIONS #81).
 */
export const PAGE_SEO_DEFAULTS: Record<SeoPageKey, { title: string; description: string }> = {
  home: {
    title: 'Al Novelle | Aesthetic Training Academy in Abu Dhabi',
    description:
      'Al Novelle is an aesthetic training academy in Abu Dhabi offering structured education in beauty therapy, clinical aesthetics, and laser technologies.',
  },
  about: {
    title: 'About Al Novelle | Advanced Aesthetic Training in Abu Dhabi',
    description:
      'Learn about Al Novelle’s vision, mission and founders, and our commitment to professional, practical aesthetic education in Abu Dhabi.',
  },
  courses: {
    title: 'Aesthetic Training Courses in Abu Dhabi | Al Novelle',
    description:
      'Explore Al Novelle’s aesthetic, beauty, laser and professional training programmes in Abu Dhabi, with practical, supervised courses for every level.',
  },
  blog: {
    title: 'Al Novelle Blog | Aesthetic Education & Insights Abu Dhabi',
    description:
      'Expert-led insights on aesthetic education, safety protocols, and beauty training in the UAE from Al Novelle, Abu Dhabi’s aesthetic training academy.',
  },
  gallery: {
    title: 'Gallery | Al Novelle Aesthetic Training Academy Abu Dhabi',
    description:
      'View Al Novelle’s academy environment, clinical training rooms, practical workstations and aesthetic education atmosphere in Abu Dhabi.',
  },
  contact: {
    title: 'Contact Al Novelle | Aesthetic Training Academy Abu Dhabi',
    description:
      'Contact Al Novelle for course enquiries, admissions, training information and academy visits in Abu Dhabi. Call, email, WhatsApp or send an enquiry.',
  },
};
