import type { Metadata } from 'next';
import { getSiteSettings } from '@/lib/data/public';
import { buildMetadata } from '@/lib/seo/metadata';

/** S-03: the HTML site map page. Not on /admin/seo (SOW: six editable static pages), so fixed copy. */
export async function generateMetadata(): Promise<Metadata> {
  return buildMetadata(await getSiteSettings(), {
    title: 'Site Map | Al Novelle Aesthetic Training Academy',
    description:
      'Every page on the Al Novelle website in one place: courses, articles, the academy gallery, admissions and contact details for our Abu Dhabi training academy.',
    path: '/sitemap',
  });
}

export default function SitemapLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
