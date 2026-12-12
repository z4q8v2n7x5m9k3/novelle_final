'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useSiteSettings } from '@/components/settings/SiteSettingsProvider';
import { withWhatsapp } from '@/lib/settings/format';
import { homeFaqs } from '@/lib/content/home-faqs';
import { optimizedImg } from '@/lib/images/optimized';

export default function FAQs() {
  const settings = useSiteSettings();
  const [activeIndex, setActiveIndex] = useState<number | null>(0);

  // Same list as the homepage FAQPage JSON-LD (S-10); contact details and hours from settings.
  const faqItems = homeFaqs(settings);

  const handleToggle = (index: number) => {
    setActiveIndex(prevIndex => (prevIndex === index ? null : index));
  };

  return (
    <section className="faq-section scroll-reveal" style={{ background: '#FAF6F0', padding: '110px 24px', overflow: 'hidden' }} id="faqs">
      <div className="container" style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
        
        {/* Main 2-Column Responsive Layout */}
        <div className="faq-split-grid" style={{ 
          display: 'grid', 
          gridTemplateColumns: '1fr 1.3fr', 
          gap: '80px',
          alignItems: 'start'
        }}>
          
          {/* LEFT SIDE: Header & Image Card */}
          <div className="faq-left-col" style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
            
            {/* Header */}
            <div>
              <div style={{ marginBottom: '16px' }}>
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
                  marginBottom: '18px',
                  border: '1px solid rgba(197, 160, 89, 0.35)',
                  boxShadow: '0 4px 12px rgba(99, 59, 44, 0.03)'
                }}>
                  <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#c5a059', marginRight: '8px' }}></span>
                  FREQUENTLY ASKED QUESTIONS
                </span>
              </div>
              <h2 style={{ 
                fontFamily: '"Hedvig Letters Serif", Georgia, serif',
                fontSize: 'clamp(2rem, 3.2vw, 2.75rem)', 
                color: '#633b2c', 
                fontWeight: 400,
                margin: '0 0 12px 0',
                lineHeight: 1.2,
                letterSpacing: '-0.02em'
              }}>
                Questions, answered
              </h2>
              <p style={{
                fontFamily: '"General Sans", sans-serif',
                fontSize: '15px',
                color: '#7a6b63',
                lineHeight: 1.65,
                margin: 0
              }}>
                Find clear answers on admissions, clinical workstation practice, qualifications, and UAE study schedules.
              </p>
            </div>

            {/* "Still Have Questions?" Image Card */}
            <div className="faq-image-card scroll-reveal reveal-from-left reveal-delay-2" style={{ 
              position: 'relative',
              borderRadius: '32px',
              overflow: 'hidden',
              height: '320px',
              border: '1px solid rgba(140, 118, 98, 0.15)',
              boxShadow: '0 8px 30px rgba(74, 55, 40, 0.02)'
            }}>
              <img 
                loading="lazy"
                {...optimizedImg('/academy-images/al-novelle-training-centre-interior.png', '(max-width: 768px) 100vw, 40vw')}
                alt="Al Novelle admissions and training space" 
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              
              {/* Glassmorphic overlay */}
              <div className="faq-glass-overlay scroll-reveal reveal-from-left reveal-delay-3" style={{ 
                position: 'absolute',
                bottom: '20px',
                left: '20px',
                right: '20px',
                background: 'rgba(140, 118, 98, 0.45)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                borderRadius: '24px',
                padding: '24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px'
              }}>
                <div>
                  <h3 style={{ 
                    fontFamily: '"Hedvig Letters Serif", Georgia, serif',
                    fontSize: '20px', 
                    color: '#FFFFFF', 
                    fontWeight: 400, 
                    margin: '0 0 4px 0' 
                  }}>
                    Still have questions?
                  </h3>
                  <p style={{ 
                    fontFamily: '"General Sans", sans-serif',
                    fontSize: '13px', 
                    color: 'rgba(255, 255, 255, 0.9)', 
                    margin: 0, 
                    fontWeight: 400 
                  }}>
                    Our admissions team is available to help.
                  </p>
                </div>

                <a 
                  href={withWhatsapp("https://wa.me/971507629543?text=Hello%20Al%20Novelle%2C%20I%20have%20a%20question%20about%20your%20programmes.", settings.whatsapp)}
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="faq-contact-btn"
                  style={{ 
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: '#FFFFFF',
                    color: '#633b2c',
                    padding: '10px 20px',
                    borderRadius: '100px',
                    fontSize: '13px',
                    fontWeight: 600,
                    textDecoration: 'none',
                    fontFamily: '"General Sans", sans-serif',
                    flexShrink: 0,
                    transition: 'all 0.3s ease'
                  }}
                >
                  WhatsApp Inquiries →
                </a>
              </div>
            </div>

          </div>

          {/* RIGHT SIDE: Accordion Items */}
          <div className="faq-right-col" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {faqItems.map((item, index) => {
              const isOpen = activeIndex === index;
              return (
                <div 
                  key={index} 
                  // The class list must not change on toggle: the scroll-reveal script adds
                  // `is-visible` to this element, and a re-rendered className would wipe it and
                  // hide the item. The open state goes in a data attribute instead.
                  className={`faq-accordion-item scroll-reveal reveal-from-right reveal-delay-${Math.min(index + 1, 6)}`}
                  data-open={isOpen}
                  onClick={() => handleToggle(index)}
                  style={{ 
                    borderRadius: '22px',
                    padding: '22px 26px',
                    cursor: 'pointer'
                  }}
                >
                  {/* Header Row */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px' }}>
                    <span className="faq-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    <h3 style={{ 
                      flex: 1,
                      fontFamily: '"Hedvig Letters Serif", Georgia, serif',
                      fontSize: '18px',
                      fontWeight: 400,
                      color: '#633b2c',
                      margin: 0,
                      lineHeight: 1.3,
                      letterSpacing: '-0.01em'
                    }}>
                      {item.q}
                    </h3>

                    {/* Toggle: a plus that turns into a cross */}
                    <span className="faq-toggle" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M8 2.5v11M2.5 8h11" /></svg>
                    </span>
                  </div>

                  {/* Body: the grid row opens to the answer's own height */}
                  <div className="faq-body">
                    <div>
                      <p style={{ 
                        fontFamily: '"General Sans", sans-serif',
                        fontSize: '14.5px',
                        color: '#8c776e', 
                        lineHeight: 1.7, 
                        fontWeight: 500,
                        margin: 0,
                        paddingTop: '16px'
                      }}>
                        {item.a}
                      </p>
                    </div>
                  </div>

                </div>
              );
            })}
          </div>

        </div>

      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .faq-accordion-item {
          background: #FFFFFF;
          border: 1px solid rgba(197, 160, 89, 0.2);
          box-shadow: 0 4px 15px rgba(99, 59, 44, 0.03);
        }
        .faq-accordion-item.is-visible { transition: opacity .7s cubic-bezier(0.22, 1, 0.36, 1), transform .7s cubic-bezier(0.22, 1, 0.36, 1), border-color .3s ease, box-shadow .3s ease, background .3s ease; }
        .faq-accordion-item:hover { border-color: rgba(152, 106, 62, 0.4); box-shadow: 0 8px 25px rgba(140, 118, 98, 0.07); }
        .faq-accordion-item[data-open="true"] {
          background: linear-gradient(180deg, #FFFFFF 0%, #FFFCF6 100%);
          border-color: rgba(197, 160, 89, 0.55);
          box-shadow: 0 14px 40px rgba(99, 59, 44, 0.08);
        }
        .faq-index { font-family: "General Sans", sans-serif; font-size: 11.5px; font-weight: 600; letter-spacing: 0.12em; color: #c5a059; flex-shrink: 0; width: 22px; }
        .faq-toggle {
          width: 38px; height: 38px; border-radius: 50%; flex-shrink: 0;
          display: flex; align-items: center; justify-content: center;
          color: #633b2c; border: 1px solid rgba(197, 160, 89, 0.4);
          transition: transform .4s cubic-bezier(0.16, 1, 0.3, 1), background .3s ease, color .3s ease, border-color .3s ease;
        }
        .faq-accordion-item[data-open="true"] .faq-toggle { transform: rotate(45deg); background: #633b2c; color: #FFFFFF; border-color: #633b2c; }
        .faq-body { display: grid; grid-template-rows: 0fr; opacity: 0; padding-left: 42px; transition: grid-template-rows .45s cubic-bezier(0.16, 1, 0.3, 1), opacity .35s ease; }
        .faq-body > div { overflow: hidden; min-height: 0; }
        .faq-accordion-item[data-open="true"] .faq-body { grid-template-rows: 1fr; opacity: 1; }
        @media (max-width: 640px) {
          .faq-body { padding-left: 0; }
          .faq-index { display: none; }
        }
        .faq-contact-btn:hover {
          background: #986A3E !important;
          color: #FFFFFF !important;
          box-shadow: 0 4px 12px rgba(152, 106, 62, 0.2);
        }
        @media (max-width: 950px) {
          .faq-split-grid {
            grid-template-columns: 1fr !important;
            gap: 40px !important;
          }
          .faq-left-col {
            order: 1 !important;
          }
          .faq-right-col {
            order: 2 !important;
          }
          .faq-image-card {
            height: 280px !important;
          }
          .faq-glass-overlay {
            flex-direction: column !important;
            align-items: flex-start !important;
            padding: 20px !important;
          }
          .faq-contact-btn {
            width: 100% !important;
            justify-content: center !important;
            margin-top: 10px !important;
          }
        }
      `}} />
    </section>
  );
}
