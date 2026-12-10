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

  const names = activeCategory === ALL ? categoriesInOrder(courses) : [activeCategory];
  const groups = names.map(name => ({ name, items: courses.filter(c => c.category === name) })).filter(g => g.items.length > 0);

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

      {/* ── CATEGORY TABS + COURSES, GROUPED BY CATEGORY ─────────
          "All" shows every category as its own titled group, so the page reads as a catalogue
          while scrolling; a tab narrows it to one group. Nothing is pinned. */}
      <section className="courses-browse" style={{ background: '#FAF6F0', padding: '32px 24px 100px 24px' }}>
        <div className="container" style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
          <div className="courses-tabs" role="group" aria-label="Filter courses by category">
            {CATEGORIES.map(cat => (
              <button key={cat} type="button" className="courses-tab" aria-pressed={activeCategory === cat} onClick={() => setActiveCategory(cat)}>
                {cat}
              </button>
            ))}
          </div>

          {groups.map(group => (
            <div key={group.name} className="courses-group">
              <div className="courses-group-head">
                <h2 className="courses-group-title">{group.name}</h2>
                <span className="courses-group-count">{group.items.length} {group.items.length === 1 ? 'course' : 'courses'}</span>
              </div>
              <div className="courses-grid">
                {group.items.map(course => (
                  <CourseCard key={course.slug} course={course} headingLevel="h3" />
                ))}
              </div>
            </div>
          ))}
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
      `}} />
    </main>
  );
}
