'use client';
import React, { useEffect, useState } from 'react';
import Navigation from '@/components/Navigation';
import BookConsultation from '@/components/BookConsultation';
import Footer from '@/components/Footer';
import { CourseCard, type CourseCardData } from '@/components/course/CourseCard';
import { categoriesInOrder } from '@/lib/courses/related';
import { optimizedBackground } from '@/lib/images/optimized';

/**
 * /courses listing UI (pre-CMS design, unchanged). Published courses come from the database in
 * listing order (C-10, C-12); the category tabs are derived from them in order of first appearance,
 * which reproduces the previous hard-coded tab order.
 */

const ALL = 'All Programmes';

export function CoursesListing({ courses }: { courses: CourseCardData[] }) {
  const [activeCategory, setActiveCategory] = useState(ALL);
  const CATEGORIES = [ALL, ...categoriesInOrder(courses)];

  // Handle direct hash navigation from hero pills (e.g. /courses#facial-skin-care-treatments)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash) {
      const hash = window.location.hash.replace('#', '');
      const found = courses.find(c => c.slug === hash);
      if (found) {
        setActiveCategory(ALL);
        setTimeout(() => {
          const el = document.getElementById(hash);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 250);
      }
    }
  }, [courses]);

  const filteredCourses = activeCategory === ALL
    ? courses
    : courses.filter(c => c.category === activeCategory);

  return (
    <main style={{ background: '#FAF6F0' }}>
      <Navigation />

      {/* ── HERO — Left Aligned, Faded Interior Background, Unified 1260px ─────── */}
      <section style={{ 
        position: 'relative',
        paddingTop: '140px', 
        paddingBottom: '60px', 
        background: `linear-gradient(180deg, rgba(250, 248, 245, 0.88) 0%, rgba(250, 248, 245, 0.98) 100%), url("${optimizedBackground('/academy-images/al-novelle-training-centre-interior.png')}") center/cover no-repeat`, 
        borderBottom: '1px solid rgba(197, 160, 89, 0.2)' 
      }}>
        <div className="container" style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
          <div style={{ maxWidth: '780px', textAlign: 'left' }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: '#FFFFFF',
              padding: '7px 16px',
              borderRadius: '100px',
              fontSize: '11px',
              letterSpacing: '2px',
              fontWeight: 700,
              color: '#633b2c',
              textTransform: 'uppercase',
              fontFamily: '"General Sans", sans-serif',
              marginBottom: '16px',
              border: '1px solid rgba(197, 160, 89, 0.35)',
              boxShadow: '0 4px 12px rgba(99, 59, 44, 0.03)'
            }}>
              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#c5a059', marginRight: '8px' }}></span>
              COURSE CATALOGUE · ABU DHABI
            </span>

            <h1 style={{
              fontFamily: '"Hedvig Letters Serif", Georgia, serif',
              fontSize: 'clamp(1.9rem, 3.1vw, 2.65rem)',
              color: '#633b2c',
              fontWeight: 400,
              lineHeight: 1.2,
              margin: '0 0 16px 0',
              letterSpacing: '-0.02em'
            }}>
              Aesthetic &amp; Beauty Training Programmes
            </h1>

            <p style={{
              fontFamily: '"General Sans", sans-serif',
              fontSize: '15.5px',
              color: '#8c776e',
              lineHeight: 1.65,
              margin: 0,
              fontWeight: 500
            }}>
              Explore Al Novelle&apos;s structured training catalogue in skin aesthetics, facial technologies, body treatments, and clinical safety in Abu Dhabi.
            </p>
          </div>
        </div>
      </section>

      {/* ── CATEGORY FILTER TABS ─────────────── */}
      <section style={{ padding: '40px 24px 32px 24px' }}>
        <div className="container" style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
          {/* Desktop Filter Pills */}
          <div className="courses-desktop-pills" style={{ 
            display: 'flex', 
            gap: '10px', 
            justifyContent: 'center', 
            flexWrap: 'wrap' 
          }}>
            {CATEGORIES.map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                style={{
                  background: activeCategory === cat ? '#633b2c' : '#FFFFFF',
                  color: activeCategory === cat ? '#FFFFFF' : '#633b2c',
                  border: activeCategory === cat ? '1px solid #633b2c' : '1px solid rgba(197, 160, 89, 0.25)',
                  padding: '10px 22px',
                  borderRadius: '100px',
                  fontSize: '13px',
                  fontFamily: '"General Sans", sans-serif',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.3s ease',
                  boxShadow: activeCategory === cat ? '0 4px 14px rgba(99, 59, 44, 0.15)' : 'none'
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Mobile Category Dropdown */}
          <div className="courses-mobile-select" style={{ display: 'none' }}>
            <div style={{ position: 'relative', width: '100%' }}>
              <select
                aria-label="Filter courses by category"
                value={activeCategory}
                onChange={e => setActiveCategory(e.target.value)}
                style={{
                  width: '100%',
                  padding: '14px 20px',
                  borderRadius: '100px',
                  border: '1px solid rgba(197, 160, 89, 0.3)',
                  background: '#FFFFFF',
                  fontSize: '14px',
                  color: '#633b2c',
                  fontFamily: '"General Sans", sans-serif',
                  fontWeight: 600,
                  appearance: 'none',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                {CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <div style={{ 
                position: 'absolute', right: '16px', top: '50%', 
                transform: 'translateY(-50%)', 
                pointerEvents: 'none', color: '#633b2c', fontSize: '10px' 
              }}>▼</div>
            </div>
          </div>
        </div>
      </section>

      {/* ── COURSES GRID ─────────────────────── */}
      <section style={{ background: '#FAF6F0', padding: '0 24px 100px 24px' }}>
        <div className="container" style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', 
            gap: '28px' 
          }}>
            {filteredCourses.map((course, i) => (
              <CourseCard key={course.slug} course={course} index={i} headingLevel="h2" />
            ))}
          </div>
        </div>
      </section>

      {/* Book Your Visit Today — Embedded Interactive Booking Form & Academy Photo */}
      <BookConsultation />

      <Footer />

      <style dangerouslySetInnerHTML={{__html: `
        :target {
          scroll-margin-top: 140px;
          border-color: #c5a059 !important;
          box-shadow: 0 0 0 3px rgba(197, 160, 89, 0.4), 0 20px 60px rgba(99, 59, 44, 0.15) !important;
          animation: target-pulse 1.8s ease;
        }
        @keyframes target-pulse {
          0% { transform: scale(1); }
          25% { transform: scale(1.02); }
          100% { transform: scale(1); }
        }
        @media (max-width: 768px) {
          .courses-desktop-pills {
            display: none !important;
          }
          .courses-mobile-select {
            display: block !important;
          }
        }
      `}} />
    </main>
  );
}
