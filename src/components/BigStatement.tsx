'use client';
import React from 'react';
import Link from 'next/link';

import { DEFAULT_SETTINGS } from '@/lib/settings/defaults';
import type { HomepageContent } from '@/lib/validation/settings';
import { LOGOMARK_IMG, optimizedImg } from '@/lib/images/optimized';

export default function BigStatement({ content = DEFAULT_SETTINGS['homepage.content'].bigStatement }: { content?: HomepageContent['bigStatement'] }) {
  const stats = [
    { value: '10+', label: 'Years clinical experience' },
    { value: '16', label: 'Approved qualifications' },
    { value: 'CIBTAC', label: 'Accredited training centre' },
    { value: 'NCLC', label: 'Certified laser curriculum' },
  ];

  return (
    <section 
      className="big-statement-section scroll-reveal" 
      style={{ 
        background: '#FAF8F5', 
        position: 'relative', 
        padding: '110px 24px',
        overflow: 'hidden'
      }} 
      id="about-academy"
    >
      <div style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
        
        {/* Unified Eyebrow Badge */}
        <div style={{ textAlign: 'left', marginBottom: '28px' }}>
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
            border: '1px solid rgba(197, 160, 89, 0.35)',
            boxShadow: '0 4px 12px rgba(99, 59, 44, 0.03)'
          }}>
            <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#c5a059', marginRight: '8px' }}></span>
            THE ACADEMY PHILOSOPHY
          </span>
        </div>

        {/* Top Split: Founders on Left, Shorter & Perfectly Sized Statement on Right */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(200px, 260px) 1fr',
          gap: '56px',
          alignItems: 'flex-start',
          marginBottom: '64px',
          textAlign: 'left'
        }} className="statement-top-grid">
          
          {/* Left Column: Two Square Photos of Dr. Azaiba & Dr. Seeta */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <span style={{
              fontFamily: '"General Sans", sans-serif',
              fontSize: '11.5px',
              color: '#8a5f36',
              fontWeight: 600,
              letterSpacing: '0.16em',
              textTransform: 'uppercase'
            }}>
              Clinical Leadership
            </span>

            <div style={{ display: 'flex', gap: '12px' }}>
              <div style={{
                width: '72px',
                height: '72px',
                borderRadius: '16px',
                overflow: 'hidden',
                border: '1.5px solid rgba(197, 160, 89, 0.35)',
                boxShadow: '0 4px 14px rgba(99, 59, 44, 0.08)',
                background: '#F5EFE6',
                flexShrink: 0
              }}>
                <img 
                  loading="lazy"
                  {...optimizedImg('/founders/dr-azaiba-salim-kara.jpg', '72px')}
                  alt="Dr. Azaiba Salim Kara" 
                  style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top' }}
                />
              </div>

              <div style={{
                width: '72px',
                height: '72px',
                borderRadius: '16px',
                overflow: 'hidden',
                border: '1.5px solid rgba(197, 160, 89, 0.35)',
                boxShadow: '0 4px 14px rgba(99, 59, 44, 0.08)',
                background: '#EAE1D5',
                flexShrink: 0
              }}>
                <img 
                  loading="lazy"
                  {...optimizedImg('/founders/dr-seeta-yadav.jpg', '72px')}
                  alt="Dr. Seeta Yadav" 
                  style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top' }}
                />
              </div>
            </div>

            <Link 
              href="#specialists" 
              className="btn-premium-light"
              style={{ marginTop: '10px' }}
            >
              <span className="btn-icon-wrapper"><img {...LOGOMARK_IMG} alt="" /></span>
              Meet Our Specialists
            </Link>
          </div>

          {/* Right Column: Shorter, Elegant Typography */}
          <div>
            <h2 style={{
              fontFamily: '"Hedvig Letters Serif", Georgia, serif',
              fontSize: 'clamp(1.5rem, 2.7vw, 2.45rem)',
              color: '#633b2c',
              fontWeight: 400,
              lineHeight: 1.28,
              textWrap: 'pretty',
              letterSpacing: '-0.02em',
              margin: 0
            }}>
              We deliver structured aesthetic education with modern clinical technology and supervised hands-on training, preparing practitioners for confident, accredited careers in Abu Dhabi.
            </h2>
          </div>
        </div>

        {/* Bottom Split: Numbers on Left, Media Card on Right */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr minmax(320px, 440px)',
          gap: '56px',
          alignItems: 'flex-end',
          textAlign: 'left'
        }} className="statement-bottom-grid">
          
          {/* Left: Section Label + 4 Numbers with Vertical Dividers */}
          <div>
            <span style={{
              display: 'block',
              fontFamily: '"General Sans", sans-serif',
              fontSize: '11.5px',
              color: '#8a5f36',
              marginBottom: '20px',
              fontWeight: 600,
              letterSpacing: '0.16em',
              textTransform: 'uppercase'
            }}>
              Numbers from our Abu Dhabi academy
            </span>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '16px',
              alignItems: 'flex-start'
            }} className="stats-row-grid">
              {stats.map((s, i) => (
                <div 
                  key={i} 
                  style={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    gap: '6px',
                    paddingRight: '12px',
                    borderRight: i < stats.length - 1 ? '1px solid rgba(197, 160, 89, 0.25)' : 'none'
                  }}
                  className="stat-col-cell"
                >
                  <span style={{
                    fontFamily: '"Hedvig Letters Serif", Georgia, serif',
                    fontSize: 'clamp(2.1rem, 3.2vw, 2.8rem)',
                    color: '#986a3e',
                    fontWeight: 400,
                    lineHeight: 1,
                    letterSpacing: '-0.03em'
                  }}>
                    {s.value}
                  </span>
                  <span style={{
                    fontFamily: '"General Sans", sans-serif',
                    fontSize: '13px',
                    color: '#756860',
                    lineHeight: 1.45,
                    fontWeight: 500
                  }}>
                    {s.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Media Card with Bottom-Left Floating Pill */}
          <div style={{
            position: 'relative',
            borderRadius: '24px',
            overflow: 'hidden',
            boxShadow: '0 16px 45px rgba(99, 59, 44, 0.08)',
            border: '1px solid rgba(197, 160, 89, 0.32)',
            background: '#F5EFE6',
            height: '280px'
          }}>
            <img 
              loading="lazy"
              {...optimizedImg(content.image, '(max-width: 768px) 100vw, 40vw')}
              alt="Al Novelle practical clinical laser training in Abu Dhabi"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />

            {/* Bottom-Left Floating Pill with Dot */}
            <div style={{
              position: 'absolute',
              bottom: '16px',
              left: '16px',
              background: 'rgba(255, 255, 255, 0.95)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              borderRadius: '100px',
              padding: '7px 16px',
              border: '1px solid rgba(197, 160, 89, 0.28)',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.08)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <span style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: '#25D366',
                display: 'inline-block'
              }} />
              <span style={{
                fontFamily: '"General Sans", sans-serif',
                fontSize: '12px',
                fontWeight: 600,
                color: '#633b2c'
              }}>
                Supervised clinical training in Abu Dhabi
              </span>
            </div>
          </div>

        </div>

      </div>

      <style dangerouslySetInnerHTML={{__html: `
        @media (max-width: 900px) {
          .statement-top-grid {
            grid-template-columns: 1fr !important;
            gap: 28px !important;
          }
          .statement-bottom-grid {
            grid-template-columns: 1fr !important;
            gap: 36px !important;
          }
          .stats-row-grid {
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 24px !important;
          }
          .stat-col-cell {
            border-right: none !important;
            padding-right: 0 !important;
          }
        }
      `}} />
    </section>
  );
}
