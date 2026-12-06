import React from 'react';
import type { Metadata } from 'next';
import Navigation from '@/components/Navigation';
import Hero from '@/components/Hero';
import BigStatement from '@/components/BigStatement';
import HomeCoursesStrip from '@/components/HomeCoursesStrip';
import FoundersSection from '@/components/FoundersSection';
import VisionMission from '@/components/VisionMission';
import Testimonials from '@/components/Testimonials';
import GalleryPreview from '@/components/GalleryPreview';
import BlogPreview from '@/components/BlogPreview';
import FAQs from '@/components/FAQs';
import BookConsultation from '@/components/BookConsultation';
import Footer from '@/components/Footer';
import WhatsAppButton from '@/components/WhatsAppButton';
import { getPostSummaries, getPublishedCourses, getSiteSettings } from '@/lib/data/public';
import { staticPageMetadata } from '@/lib/seo/metadata';
import { faqPageJsonLd, serializeJsonLd } from '@/lib/seo/jsonld';
import { homeFaqs } from '@/lib/content/home-faqs';
import { toPublicSettings } from '@/lib/settings/format';
import { toCard } from '@/lib/blog/public-view';

/** S-03: from /admin/seo (seo.page.home), with code defaults. */
export async function generateMetadata(): Promise<Metadata> {
  return staticPageMetadata('home', await getSiteSettings());
}

/** The homepage blog preview reads live posts, so the page revalidates with the blog (B-05). */
export const revalidate = 60;

async function latestPosts() {
  try {
    return (await getPostSummaries()).slice(0, 3).map(toCard);
  } catch {
    return []; // Database unreachable: hide the preview rather than fail the homepage.
  }
}

/** Published courses for the hero pills and the courses strip (C-12). */
async function homeCourses() {
  try {
    return await getPublishedCourses();
  } catch {
    return []; // Database unreachable: the hero and strip render without course items.
  }
}

export default async function Home() {
  const [posts, courses] = await Promise.all([latestPosts(), homeCourses()]);
  const heroCourses = courses.map((c) => ({ slug: c.slug, title: c.title, pill_label: c.pill_label, hero_image_url: c.hero_image_url }));
  const tracks = courses.slice(0, 4).map((c) => ({
    id: c.slug,
    badge: `${c.pill_label || c.category || 'Programme'} · Abu Dhabi`,
    title: c.title,
    meta: c.duration || c.badge || '',
    image: c.hero_image_url || '/academy-images/training-consultation.png',
  }));
  // Homepage text and images from site settings (P5; formerly src/content.json, read at runtime).
  const settings = await getSiteSettings();
  const homepageContent = settings['homepage.content'];
  // S-10: FAQPage from the same list the visible FAQ section renders.
  const faqLd = faqPageJsonLd(homeFaqs(toPublicSettings(settings)).map((f) => ({ question: f.q, answer: f.a })));

  return (
    <main>
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqLd) }} />}
      <Navigation />
      
      {/* Hero — published courses (max 16) in the orbital carousel, each linking to its course page */}
      <Hero content={homepageContent.hero} courses={heroCourses} />

      {/* About the Academy / We deliver... + Numbers + Media Card (Image 2 Inspiration) */}
      <BigStatement content={homepageContent.bigStatement} />

      {/* Discover Our Signature Aesthetic Tracks (Image 3 Inspiration) */}
      <HomeCoursesStrip tracks={tracks} />

      {/* Clinical Leadership, One Academy — Specialists Switcher (Image 5 Inspiration) */}
      <FoundersSection />

      {/* Supervised Clinical Practice — Concise 1-line title & authentic workstation photography */}
      <VisionMission />

      {/* What Our Learners Say — 4.9 rating and graduate practitioner feedback (Image 4 Inspiration) */}
      <Testimonials />

      {/* Gallery Preview — Authentic Al Novelle interior photography */}
      <GalleryPreview />

      {/* Academy Insights — 3-card grid matching Inspiration notes */}
      <BlogPreview blogs={posts} />

      {/* FAQs — Questions, answered accordion */}
      <FAQs />

      {/* Book Your Visit Today — Embedded Interactive Booking Form & Academy Photo */}
      <BookConsultation />

      <Footer />

      {/* Floating WhatsApp button */}
      <WhatsAppButton />
    </main>
  );
}
