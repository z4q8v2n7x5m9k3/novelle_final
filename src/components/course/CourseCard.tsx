'use client';
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSiteSettings } from '@/components/settings/SiteSettingsProvider';
import { withWhatsapp } from '@/lib/settings/format';
import { optimizedImg } from '@/lib/images/optimized';

/**
 * Course card from the /courses listing (pre-CMS design, unchanged), shared with the related
 * courses on each course page. Data now comes from the database (C-12); the title and image link
 * to the course page (C-01). The CTA follows the course's availability (DECISIONS: replaces the
 * hard-coded SPMU special case: "Enquiry / Pending Confirmation" → "Enquire for Schedule").
 */

export type CourseCardData = {
  slug: string;
  title: string;
  title_ar: string | null;
  tagline: string | null;
  eligibility: string | null;
  hero_image_url: string | null;
  hero_image_alt: string | null;
  badge: string | null;
  availability: string | null;
  category: string | null;
};

export function courseCtaLabel(availability: string | null): string {
  if (availability === 'Coming Soon (Register Interest)') return 'Register Your Interest';
  if (availability === 'Enquiry / Pending Confirmation') return 'Enquire for Schedule';
  return 'Enquire for Intake & Details';
}

const WA_BASE_URL = 'https://wa.me/971507629543';

function useInView() {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } },
      { threshold: 0.06 }
    );
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return { ref, visible };
}



export const WhatsAppIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="#25D366" style={{ flexShrink: 0 }}>
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
  </svg>
);

/**
 * `headingLevel`: h2 on the /courses listing (directly under the page h1), h3 under "Related
 * courses" (an h2). The inline styles fix the look, so the level never changes the design.
 */
export function CourseCard({ course, index, headingLevel = 'h3' }: { course: CourseCardData; index: number; headingLevel?: 'h2' | 'h3' }) {
  const Heading = headingLevel;
  const { ref, visible } = useInView();
  const { whatsapp } = useSiteSettings();

  const isPendingIntake = course.availability === 'Coming Soon (Register Interest)';
  const ctaLabel = courseCtaLabel(course.availability);
  const href = `/courses/${course.slug}`;

  const waMessage = encodeURIComponent(
    `Hello Al Novelle, I would like to enquire about the ${course.title} programme.`
  );
  const waUrl = `${withWhatsapp(WA_BASE_URL, whatsapp)}?text=${waMessage}`;

  return (
    <div
      id={course.slug}
      ref={ref}
      className="course-catalogue-card"
      style={{
        background: '#FFFFFF',
        borderRadius: '24px',
        border: '1px solid rgba(197, 160, 89, 0.18)',
        display: 'flex', 
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
        boxShadow: '0 4px 24px rgba(99, 59, 44, 0.04)',
        transition: 'transform 0.4s cubic-bezier(0.16,1,0.3,1), box-shadow 0.4s ease, border-color 0.4s ease, opacity 0.5s ease',
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(24px)',
        transitionDelay: `${index * 0.04}s`,
        scrollMarginTop: '140px'
      }}
      onMouseEnter={e => {
        const el = e.currentTarget as HTMLDivElement;
        el.style.transform = 'translateY(-6px)';
        el.style.boxShadow = '0 20px 60px rgba(99, 59, 44, 0.1)';
        el.style.borderColor = 'rgba(197, 160, 89, 0.35)';
      }}
      onMouseLeave={e => {
        const el = e.currentTarget as HTMLDivElement;
        el.style.transform = 'translateY(0)';
        el.style.boxShadow = '0 4px 24px rgba(99, 59, 44, 0.04)';
        el.style.borderColor = 'rgba(197, 160, 89, 0.18)';
      }}
    >
      {/* Course Image */}
      <div style={{ height: '210px', overflow: 'hidden', position: 'relative', background: '#F5EFE6' }}>
        <Link href={href} tabIndex={-1} aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%' }}>
          <img
            loading="lazy"
            {...optimizedImg(course.hero_image_url, '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw')}
            alt={course.hero_image_alt || course.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.6s ease' }}
            onMouseEnter={e => (e.currentTarget.style.transform = 'scale(1.05)')}
            onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1)')}
          />
        </Link>
        <div style={{ position: 'absolute', top: '16px', left: '16px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ 
            background: 'rgba(99, 59, 44, 0.88)', 
            backdropFilter: 'blur(8px)',
            color: '#FFFFFF', 
            fontSize: '11px', 
            fontWeight: 600, 
            letterSpacing: '0.06em', 
            textTransform: 'uppercase', 
            padding: '5px 12px', 
            borderRadius: '100px' 
          }}>
            {course.badge}
          </span>
        </div>

        {isPendingIntake && (
          <div style={{ position: 'absolute', bottom: '12px', left: '16px', right: '16px' }}>
            <span style={{ 
              display: 'block',
              textAlign: 'center',
              background: 'rgba(197, 160, 89, 0.95)', 
              color: '#FFFFFF', 
              fontSize: '10.5px', 
              fontWeight: 700, 
              letterSpacing: '0.06em',
              textTransform: 'uppercase', 
              padding: '4px 10px', 
              borderRadius: '6px' 
            }}>
              Coming Soon · Register Your Interest
            </span>
          </div>
        )}
      </div>

      <div style={{ padding: '28px 24px 20px', display: 'flex', flexDirection: 'column', textAlign: 'left', flexGrow: 1 }}>
        <div style={{ marginBottom: '8px' }}>
          <span style={{ fontSize: '13px', color: '#c5a059', fontFamily: '"General Sans", sans-serif', fontWeight: 600, display: 'block', direction: 'rtl', textAlign: 'left' }}>
            {course.title_ar}
          </span>
          <Heading style={{
            fontFamily: '"Hedvig Letters Serif", Georgia, serif',
            fontSize: '20px',
            color: '#633b2c',
            fontWeight: 400,
            lineHeight: 1.3,
            margin: '4px 0 10px 0',
            letterSpacing: '-0.01em',
          }}>
            <Link href={href} className="course-card-title-link" style={{ color: 'inherit', textDecoration: 'none' }}>
              {course.title}
            </Link>
          </Heading>
        </div>

        <p style={{
          fontFamily: '"General Sans", sans-serif',
          fontSize: '14px',
          color: '#8c776e',
          lineHeight: 1.6,
          margin: '0 0 16px 0',
          flexGrow: 1,
        }}>
          {course.tagline}
        </p>

        {/* Target Audience Metadata (No Faculty as per client instruction) */}
        <div style={{ borderTop: '1px solid rgba(197, 160, 89, 0.15)', paddingTop: '14px', marginTop: 'auto', marginBottom: '18px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#7A6B63', fontFamily: '"General Sans", sans-serif' }}>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'baseline', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, color: '#986A3E' }}>Target Audience:</span>
            <span style={{ color: '#633b2c', lineHeight: 1.5 }}>{course.eligibility}</span>
          </div>
        </div>

        {/* Action Button: Brown button with Green WhatsApp Icon */}
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            background: '#845E35',
            color: '#FFFFFF',
            padding: '12px 20px',
            borderRadius: '100px',
            fontSize: '13px',
            fontWeight: 600,
            textDecoration: 'none',
            fontFamily: '"General Sans", sans-serif',
            transition: 'all 0.3s ease',
            boxShadow: '0 4px 14px rgba(132, 94, 53, 0.2)',
            textAlign: 'center'
          }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLElement).style.background = '#6E4D2B';
            (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLElement).style.background = '#845E35';
            (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="#25D366">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
          </svg>
          <span>{ctaLabel}</span>
        </a>
      </div>
    </div>
  );
}
