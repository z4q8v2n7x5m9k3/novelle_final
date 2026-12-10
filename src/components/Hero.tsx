'use client';
import React, { useEffect, useRef } from 'react';
import Link from 'next/link';

import { useSiteSettings } from '@/components/settings/SiteSettingsProvider';
import { whatsappUrl } from '@/lib/settings/format';
import { DEFAULT_SETTINGS } from '@/lib/settings/defaults';
import type { HomepageContent } from '@/lib/validation/settings';
import { LOGOMARK_IMG, optimizedBackground, optimizedImg } from '@/lib/images/optimized';

export const GENERAL_WA_TEXT = 'Hello Al Novelle Academy, I would like to know more about your courses.';

export type HeroCourse = { slug: string; title: string; pill_label: string | null; hero_image_url: string | null };

export default function Hero({ content = DEFAULT_SETTINGS['homepage.content'].hero, courses = [] }: { content?: HomepageContent['hero']; courses?: HeroCourse[] }) {
  const WA_URL = whatsappUrl(useSiteSettings().whatsapp, GENERAL_WA_TEXT);
  const bgRef = useRef<HTMLDivElement>(null);

  // Parallax without re-rendering: one transform write per animation frame, skipped for
  // reduced motion and once the hero has scrolled out of view.
  useEffect(() => {
    const el = bgRef.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      if (y < window.innerHeight * 1.5) el.style.transform = `translate3d(0, ${Math.round(y * 0.18)}px, 0)`;
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); if (frame) cancelAnimationFrame(frame); };
  }, []);

  // Display the approved catalogue courses in the orbital presentation (16 items)
  const heroCourses = courses.slice(0, 16); // published courses in listing order (C-12)

  return (
    <section className="framer-1bf1z5p-wrapper" style={{
      backgroundColor: '#FAF8F5',
      padding: '108px 5% 0 5%',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      width: '100%',
      overflow: 'hidden',
      position: 'relative'
    }}>
      {/* INJECT RADIAL CAROUSEL MATH & GLASSMORPHIC STYLING */}
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes spin-slow {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes hero-bg-kenburns {
          from { scale: 1.08; }
          to { scale: 1; }
        }
        @keyframes hero-rise-in {
          from {
            opacity: 0;
            transform: translate3d(0, 28px, 0);
            filter: blur(6px);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
            filter: blur(0);
          }
        }
        @keyframes hero-orbit-pop {
          from {
            opacity: 0;
            transform: translateX(-50%) translate3d(0, 48px, 0) scale(0.94);
            filter: blur(6px);
          }
          to {
            opacity: 1;
            transform: translateX(-50%) translate3d(0, 0, 0) scale(1);
            filter: blur(0);
          }
        }
        .hero-main-card {
          width: 100%;
          max-width: 1820px;
          border-radius: 40px;
          position: relative;
          padding: 72px 24px 304px 24px;
          overflow: hidden;
          box-shadow: 0 20px 50px rgba(99, 59, 44, 0.05);
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }
        .hero-bg-parallax {
          position: absolute;
          top: -10%;
          left: 0;
          width: 100%;
          height: 120%;
          background-image: url('${optimizedBackground(content.backgroundImage)}');
          background-size: cover;
          background-position: center;
          z-index: 0;
          will-change: transform;
          pointer-events: none;
          animation: hero-bg-kenburns 1.55s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hero-overlay {
          position: absolute;
          inset: 0;
          background:
            radial-gradient(circle at center 26%, rgba(28, 16, 10, 0.76) 0%, rgba(49, 27, 17, 0.62) 36%, rgba(49, 27, 17, 0.40) 66%, rgba(49, 27, 17, 0.22) 100%),
            linear-gradient(to bottom, rgba(18, 12, 9, 0.88) 0%, rgba(49, 27, 17, 0.62) 46%, rgba(49, 27, 17, 0.34) 100%);
          z-index: 1;
        }
        .hero-content-top {
          position: relative;
          z-index: 10;
          max-width: 820px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 18px;
          margin-top: 24px;
        }
        .hero-tagline,
        .hero-title,
        .hero-description,
        .hero-btn-container {
          opacity: 0;
          animation: hero-rise-in 0.95s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hero-tagline { animation-delay: 0.25s; }
        .hero-title { animation-delay: 0.42s; }
        .hero-description { animation-delay: 0.58s; }
        .hero-btn-container { animation-delay: 0.76s; }
        .hero-tagline {
          display: inline-flex;
          align-items: center;
          gap: 14px;
          font-size: 12px;
          font-weight: 600;
          color: #e6c890 !important;
          letter-spacing: 0.24em;
          text-transform: uppercase;
        }
        .hero-tagline::before,
        .hero-tagline::after {
          content: '';
          width: 28px;
          height: 1px;
          background: rgba(230, 200, 144, 0.6);
        }
        .hero-title {
          font-family: var(--font-heading), Georgia, serif;
          font-size: clamp(2.4rem, 4.6vw, 3.9rem);
          color: #ffffff !important;
          line-height: 1.06;
          font-weight: 400;
          letter-spacing: -0.03em;
          margin: 4px 0 2px;
        }
        .hero-description {
          font-size: clamp(15px, 1.2vw, 16px);
          color: rgba(255, 253, 249, 0.86);
          line-height: 1.65;
          max-width: 500px;
          text-wrap: pretty;
          margin-bottom: 8px;
        }
        .hero-btn-container {
          display: flex;
          gap: 16px;
          justify-content: center;
          flex-wrap: wrap;
          margin-bottom: 24px;
          z-index: 10;
        }
        .hero-btn-primary {
          background-color: var(--deep-gold);
          color: var(--white);
          padding: 13px 28px;
          min-width: 170px;
          text-align: center;
          border-radius: 30px;
          font-size: 13.5px;
          font-weight: 600;
          letter-spacing: 0.5px;
          transition: all 0.3s ease;
          border: 1px solid var(--deep-gold);
          text-decoration: none;
          display: inline-block;
        }
        .hero-btn-primary:hover {
          background-color: #a87848;
          color: var(--white);
          border-color: #a87848;
          transform: translateY(-2px);
          box-shadow: 0 8px 20px rgba(152, 106, 62, 0.3);
        }
        .hero-btn-secondary {
          background-color: rgba(255, 255, 255, 0.12);
          color: var(--white);
          padding: 13px 28px;
          min-width: 170px;
          text-align: center;
          border-radius: 30px;
          font-size: 13.5px;
          font-weight: 600;
          letter-spacing: 0.5px;
          border: 1px solid rgba(255, 255, 255, 0.3);
          transition: all 0.3s ease;
          backdrop-filter: blur(10px);
          text-decoration: none;
          display: inline-block;
        }
        .hero-btn-secondary:hover {
          background-color: var(--white);
          color: #311B11;
          transform: translateY(-2px);
        }
        .hero-carousel-wrapper {
          position: absolute;
          /* Orbit geometry: with 16 pills the inner ends sit on a circle of radius
             (R - top margin - pill height). Its circumference / 16 must exceed the pill width,
             or neighbouring pills overlap near the centre. 700px keeps ~55px per 48px pill. */
          bottom: -374px;
          left: 50%;
          transform: translateX(-50%);
          width: 700px;
          height: 700px;
          z-index: 3;
          opacity: 0;
          animation: hero-orbit-pop 1.15s cubic-bezier(0.16, 1, 0.3, 1) 0.92s both;
        }
        .hero-carousel-spin {
          position: relative;
          width: 100%;
          height: 100%;
          border-radius: 50%;
          animation: spin 85s linear infinite;
        }
        .hero-carousel-spin:hover,
        .hero-carousel-spin:focus-within {
          animation-play-state: paused;
        }
        .hero-orbit-item {
          position: absolute;
          height: 100%;
          width: 48px;
          left: calc(50% - 24px);
          top: 0;
          transform-origin: center center;
          display: flex;
          justify-content: center;
          align-items: flex-start;
          pointer-events: none;
        }
        .hero-treatment-pill {
          /* No backdrop blur: sixteen moving blurred layers made scrolling stutter. */
          background: rgba(255, 255, 255, 0.16);
          border: 1px solid rgba(255, 255, 255, 0.26);
          border-radius: 9999px;
          padding: 6px 4px 14px 4px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: flex-start;
          gap: 10px;
          width: 48px;
          height: 186px;
          margin-top: 25px;
          transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
          pointer-events: auto;
          cursor: pointer;
          text-decoration: none;
          overflow: hidden;
        }
        .hero-treatment-pill:hover {
          background: rgba(255, 255, 255, 0.22);
          border-color: rgba(255, 255, 255, 0.5);
          transform: scale(1.08);
          box-shadow: 0 8px 25px rgba(255, 255, 255, 0.15);
        }
        .hero-pill-img {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          object-fit: cover;
          border: 1px solid rgba(255, 255, 255, 0.35);
          flex-shrink: 0;
          display: block;
        }
        .hero-pill-text {
          writing-mode: vertical-rl;
          text-orientation: mixed;
          transform: rotate(180deg);
          font-size: 10.5px;
          font-weight: 500;
          color: #ffffff;
          white-space: nowrap;
          letter-spacing: 0.2px;
          flex-shrink: 0;
          max-height: 130px;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .hero-center-curve-svg {
          position: absolute;
          bottom: -3px;
          left: 50%;
          transform: translateX(-50%);
          width: 310px;
          height: 90px;
          z-index: 4;
          fill: #FAF8F5;
          pointer-events: none;
        }
        .hero-center-badge {
          position: absolute;
          bottom: 0;
          left: 50%;
          transform: translateX(-50%);
          width: 180px;
          height: 90px;
          z-index: 5;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding-top: 15px;
          cursor: pointer;
          text-decoration: none;
          background: transparent;
          border-radius: 0;
          box-shadow: none;
          transition: all 0.3s ease;
        }
        .hero-center-badge:hover {
          transform: translateX(-50%) scale(1.02);
        }
        .hero-badge-logo-container {
          transition: transform 0.3s ease;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 12px;
        }
        .hero-center-badge:hover .hero-badge-logo-container {
          transform: scale(1.1);
        }
        .hero-center-badge:hover .hero-badge-cta {
          color: var(--gold-dark);
        }
        .hero-badge-logo {
          width: 32px;
          height: 32px;
          object-fit: contain;
          animation: spin-slow 20s linear infinite;
        }
        .hero-badge-cta {
          font-size: 13px;
          font-weight: 600;
          color: var(--charcoal);
          letter-spacing: 0.2px;
          text-align: center;
        }

        /* Responsive spacing rules */
        @media (min-width: 1200px) {
          .hero-main-card {
            padding: 80px 40px 304px 40px;
          }
          .hero-carousel-wrapper {
            width: 700px;
            height: 700px;
            bottom: -374px;
          }
          .hero-orbit-item {
            width: 50px;
            left: calc(50% - 25px);
          }
          .hero-treatment-pill {
            width: 48px;
            height: 186px;
            padding: 6px 4px 14px 4px;
            margin-top: 25px;
            transform: none;
            transform-origin: center center;
            gap: 10px;
            overflow: hidden;
          }
          .hero-treatment-pill:hover {
            transform: scale(1.08) !important;
          }
          .hero-pill-img {
            width: 36px;
            height: 36px;
            flex-shrink: 0;
          }
          .hero-pill-text {
            font-size: 11.5px;
            flex-shrink: 0;
            max-height: 120px;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .hero-center-curve-svg {
            width: 380px;
            height: 110px;
            bottom: -3px !important;
          }
          .hero-center-badge {
            width: 220px;
            height: 110px;
            padding-top: 20px;
          }
          .hero-badge-logo-container {
            margin-bottom: 14px !important;
          }
          .hero-badge-logo {
            width: 38px;
            height: 38px;
          }
          .hero-badge-cta {
            font-size: 14px;
          }
        }
        @media (max-width: 900px) {
          /* The orbit is wider than the card on small screens: fade its sides so pills
             dissolve at the edge instead of being sliced off. */
          .hero-carousel-wrapper {
            -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 22%, #000 78%, transparent 100%);
            mask-image: linear-gradient(90deg, transparent 0, #000 22%, #000 78%, transparent 100%);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .hero-bg-parallax, .hero-tagline, .hero-title, .hero-description, .hero-btn-container,
          .hero-carousel-wrapper, .hero-carousel-spin, .hero-badge-logo {
            animation: none !important;
            opacity: 1;
          }
        }
        @media (max-width: 640px) {
          .hero-tagline, .hero-title, .hero-description, .hero-btn-container {
            animation-duration: 0.7s;
          }
          /* Two slim, equal buttons stacked; no logomark circle on phones. */
          .hero-btn-container {
            flex-direction: column;
            align-items: center;
            width: 100%;
            gap: 10px !important;
            padding: 0;
            margin: 10px auto 18px !important;
          }
          .hero-btn-container .btn-premium,
          .hero-btn-container .btn-premium-glass {
            width: 100%;
            max-width: 264px;
            height: 44px;
            justify-content: center;
            padding: 0 24px;
            font-size: 14px;
            font-weight: 600;
          }
          .hero-btn-container .btn-icon-wrapper { display: none; }
          .hero-content-top { gap: 14px; margin-top: 8px; }
          .hero-tagline { font-size: 10.5px; letter-spacing: 0.2em; gap: 10px; }
          .hero-tagline::before, .hero-tagline::after { width: 18px; }
          .hero-title { font-size: min(2.3rem, 8.5vw); line-height: 1.1; letter-spacing: -0.035em; }
          .hero-description { font-size: 15px; line-height: 1.6; max-width: 320px; text-wrap: pretty; margin-bottom: 4px; }
          .hero-btn-primary, .hero-btn-secondary {
            width: 100%;
            text-align: center;
            padding: 12px 20px;
            font-size: 13px;
          }
          .framer-1bf1z5p-wrapper {
            padding-top: 94px !important;
          }
          .hero-main-card {
            border-radius: 20px;
            padding: 44px 12px 246px 12px;
          }
          .hero-carousel-wrapper {
            width: 600px;
            height: 600px;
            bottom: -348px;
          }
          .hero-orbit-item {
            width: 40px;
            left: calc(50% - 20px);
          }
          .hero-treatment-pill {
            width: 36px;
            height: 150px;
            padding: 4px 3px 10px 3px;
            margin-top: 12px;
            transform: none;
            transform-origin: center center;
            gap: 8px;
            overflow: hidden;
          }
          .hero-treatment-pill:hover {
            transform: scale(1.08) !important;
          }
          .hero-pill-img {
            width: 26px;
            height: 26px;
            flex-shrink: 0;
          }
          .hero-pill-text {
            font-size: 9.5px;
            flex-shrink: 0;
            max-height: 100px;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .hero-center-curve-svg {
            width: 260px;
            height: 75px;
          }
          .hero-center-badge {
            width: 150px;
            height: 75px;
            padding-top: 10px;
          }
          .hero-badge-logo {
            width: 28px;
            height: 28px;
            margin-bottom: 8px;
          }
          .hero-badge-cta {
            font-size: 11px;
          }
        }
      `}} />

      {/* CORE HERO WRAPPER CARD */}
      <div className="hero-main-card">
        {/* HARDWARE-ACCELERATED DYNAMIC PARALLAX BACKGROUND */}
        <div ref={bgRef} className="hero-bg-parallax" />
        <div className="hero-overlay" />

        {/* CENTERED HEADER CONTENT */}
        <div className="hero-content-top">
          <span className="hero-tagline">{content.tagline}</span>
          <h1 className="hero-title">
            {content.titleLine1}
            {content.titleLine2 && (
              <>
                <br />
                <span style={{ display: 'block', color: '#f0d9ae' }}>{content.titleLine2}</span>
              </>
            )}
          </h1>
          <p className="hero-description">{content.description}</p>

          {/* SIGNATURE NOVELLE BUTTONS WITH ROTATING LOGOMARK */}
          <div className="hero-btn-container" style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '24px', zIndex: 10 }}>
            <Link href="/courses" className="btn-premium">
              <span className="btn-icon-wrapper"><img {...LOGOMARK_IMG} alt="" /></span>
              Explore Courses
            </Link>
            <a href={WA_URL} target="_blank" rel="noopener noreferrer" className="btn-premium-glass">
              <span className="btn-icon-wrapper"><img {...LOGOMARK_IMG} alt="" /></span>
              Speak to Admissions
            </a>
          </div>
        </div>

        {/* RADIAL SPINNING TREATMENT PILLS CAROUSEL */}
        <div className="hero-carousel-wrapper">
          <div className="hero-carousel-spin">
            {heroCourses.map((cat: HeroCourse, idx: number) => {
              const angle = idx * (360 / heroCourses.length);
              return (
                <div 
                  key={cat.slug} 
                  className="hero-orbit-item"
                  style={{ transform: `rotate(${angle}deg)` } as React.CSSProperties}
                >
                  <Link href={`/courses/${cat.slug}`} className="hero-treatment-pill" aria-label={`Explore ${cat.title}`}>
                    <img {...optimizedImg(cat.hero_image_url, '96px')} alt="" className="hero-pill-img" />
                    <span className="hero-pill-text">{cat.pill_label}</span>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>

        {/* SEAMLESS LUXURY ORGANIC DOME SVG */}
        <svg className="hero-center-curve-svg" viewBox="0 0 310 90" preserveAspectRatio="none">
          <path d="M 0 90 L 16 90 C 41 90, 53 78, 65 65 C 78 53, 98 0, 155 0 C 212 0, 232 53, 245 65 C 257 78, 269 90, 294 90 L 310 90 Z" />
        </svg>

        {/* INNER PREMIUM CENTER BUTTON */}
        <Link href="/courses" className="hero-center-badge">
          <div className="hero-badge-logo-container">
            <img {...LOGOMARK_IMG} alt="Al Novelle" className="hero-badge-logo" />
          </div>
          <span className="hero-badge-cta">Explore our programmes</span>
        </Link>
      </div>
    </section>
  );
}
