'use client';

import React from 'react';
import Link from 'next/link';
import Navigation from '@/components/Navigation';
import BookConsultation from '@/components/BookConsultation';
import Footer from '@/components/Footer';
import WhatsAppButton from '@/components/WhatsAppButton';
import { useSiteSettings } from '@/components/settings/SiteSettingsProvider';
import { withWhatsapp } from '@/lib/settings/format';
import { LOGOMARK_IMG, optimizedBackground, optimizedImg } from '@/lib/images/optimized';

const WA_URL = 'https://wa.me/971507629543?text=Hello%20Al%20Novelle%2C%20I%20would%20like%20to%20know%20more%20about%20your%20courses.';

const standards = [
  ['01', 'Practical Learning', 'Supervised skills developed through guided clinical and salon experience in our Abu Dhabi academy.'],
  ['02', 'Safety-Led Training', 'Strict habits built around hygiene, contraindication awareness, and responsible client care.'],
  ['03', 'Internationally Inspired', 'Curriculum benchmarked to CIBTAC and NCLC standards.'],
  ['04', 'UAE-Focused Excellence', 'Professional education shaped for regulatory awareness and long-term career growth in the UAE.'],
];

/** Core values, as supplied by the founders (DECISIONS #116). */
const coreValues = [
  ['Excellence', 'Setting higher standards.'],
  ['Knowledge', 'Learning through science and innovation.'],
  ['Integrity', 'Upholding ethics and professionalism.'],
  ['Empowerment', 'Building confidence and capability.'],
  ['Growth', 'Inspiring continuous development.'],
];

/** "Why We Started Al Novelle", as supplied by the founders (DECISIONS #116). */
const storyParagraphs = [
  'Al Novelle was born from a shared belief that the future of the beauty and aesthetics industry depends on the quality of education behind it.',
  'Through our individual journeys in the industry, we recognised a growing need for education that goes beyond certificates and classroom learning. We saw the importance of bridging the gap between theoretical knowledge and real-world practice, between learning a technique and truly understanding the science behind it.',
  'We started Al Novelle because we believe that every professional deserves more than just training. They deserve an education that builds confidence, develops competence, encourages critical thinking and prepares them to practise with knowledge, responsibility and integrity.',
  'Our vision was to create an institution where science meets skill, where internationally recognised qualifications are supported by meaningful hands-on experience, and where education is delivered by professionals who understand the realities and responsibilities of the industry.',
  'We wanted to build more than a training centre. We wanted to create a learning environment that inspires growth, nurtures talent and raises professional standards.',
  'At Al Novelle, we believe that beauty education should never stand still. The industry evolves, technology advances and expectations grow. Education must evolve with it.',
  'Al Novelle is our commitment to shaping a more knowledgeable, skilled and confident generation of beauty and aesthetic professionals.',
  'Because ultimately, we are not just training professionals to perform treatments. We are empowering them to understand, excel and lead with confidence.',
];

/** Founder introductions, as supplied by the founders (DECISIONS #116). */
const azaibaBio = [
  'With over a decade of experience in the medical aesthetics and beauty industry, Dr. Azaiba Salim Kara brings together clinical expertise, international training experience and a deep passion for advancing professional education.',
  'Originally from Mumbai, India, she began her journey in aesthetics under the mentorship of renowned aesthetic physicians before establishing her practice and professional career in Dubai in 2013. Since then, she has built extensive hands-on experience in advanced aesthetic treatments, laser technologies, skin rejuvenation, mesotherapy and chemical peels.',
  'A qualified aesthetic practitioner and NCLC-certified laser specialist, Dr. Azaiba has developed a strong reputation as both a practitioner and an educator. Her work extends beyond clinical practice, having trained and mentored doctors, nurses, laser therapists and beauty professionals from different parts of the world. She has also contributed to the development of professional training programmes and educational curricula, with a particular focus on translating scientific knowledge into safe, effective and practical clinical skills.',
  'As Founder and Managing Director of Al Novelle Advanced Aesthetic Training, her vision is to elevate the standards of beauty and aesthetic education through internationally recognised qualifications, evidence-informed training and practical excellence.',
  'She believes that true expertise is not simply about mastering a treatment or technique; it is about understanding the science behind it, respecting the responsibility that comes with it and having the confidence to deliver results with integrity.',
  'Her philosophy is simple: educate with purpose, train with excellence and empower professionals to make a lasting difference in the industry.',
];

const seetaBio = [
  'Dr. Seeta Yadav is a CIBTAC-qualified aesthetic educator and clinical trainer with a strong commitment to advancing professional education in the beauty and aesthetics industry.',
  'Driven by a science-first approach to aesthetics, she believes that exceptional practitioners are built on a foundation of sound knowledge, structured education and practical competence. Her approach to teaching places equal importance on understanding the science behind treatments, maintaining professional standards and developing the confidence to translate knowledge into practice.',
  'As Co-Founder and Academic Director of Al Novelle Advanced Aesthetic Training, Dr. Seeta leads the academic vision and educational direction of the institution. She plays a key role in curriculum development, academic planning, training standards and the delivery of high-quality educational programmes designed to meet the evolving needs of the aesthetics and beauty industry.',
  'Passionate about nurturing the next generation of beauty and aesthetic professionals, she is committed to creating an educational environment where learning goes beyond theory, encouraging critical thinking, practical excellence, ethical practice and lifelong professional development.',
  'Her vision is to make education the foundation of excellence, empowering professionals with the knowledge, skills and confidence to grow, excel and make a meaningful contribution to the industry.',
  'Her philosophy: Teach with science, lead with integrity and empower through education.',
];

/**
 * Long supplied text, formatted for reading: a slightly stronger opening paragraph, quieter body
 * paragraphs and the closing line set apart as a serif pull-quote. The words are unchanged.
 */
function Prose({ paragraphs, size = 14.5 }: { paragraphs: string[]; size?: number }) {
  const last = paragraphs.length - 1;
  return (
    <div className="about-prose">
      {paragraphs.map((text, i) => {
        if (i === last) {
          return (
            <p key={i} style={{
              fontFamily: '"Hedvig Letters Serif", Georgia, serif',
              fontSize: `${size + 1.5}px`,
              fontStyle: 'italic',
              color: '#633b2c',
              lineHeight: 1.55,
              margin: '22px 0 0 0',
              padding: '2px 0 2px 18px',
              borderLeft: '2px solid #c5a059'
            }}>
              {text}
            </p>
          );
        }
        return (
          <p key={i} style={{
            fontFamily: '"General Sans", sans-serif',
            fontSize: `${i === 0 ? size + 0.5 : size}px`,
            color: i === 0 ? '#6b574d' : '#8c776e',
            fontWeight: i === 0 ? 500 : 400,
            lineHeight: 1.7,
            margin: '0 0 12px 0'
          }}>
            {text}
          </p>
        );
      })}
    </div>
  );
}

export default function AboutPage() {
  const { whatsapp } = useSiteSettings();
  return (
    <main style={{ background: '#FAF8F5' }}>
      <Navigation />

      {/* Hero — Left-Aligned, Faded Interior Background, Unified 1260px */}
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
              ABOUT AL NOVELLE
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
              A New Standard for Aesthetic Education
            </h1>

            <p style={{
              fontFamily: '"Hedvig Letters Serif", Georgia, serif',
              fontSize: 'clamp(1.05rem, 1.5vw, 1.3rem)',
              color: '#986A3E',
              fontStyle: 'italic',
              lineHeight: 1.3,
              margin: '0 0 14px 0'
            }}>
              Elevating Skills. Empowering Futures.
            </p>

            <p style={{
              fontFamily: '"General Sans", sans-serif',
              fontSize: '16px',
              color: '#8c776e',
              lineHeight: 1.65,
              margin: '0 0 28px 0',
              fontWeight: 500
            }}>
              Al Novelle brings clinical science, hands-on practical skill, and professional ambition together in Abu Dhabi.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
              <Link href="/courses" className="btn-premium">
                <span className="btn-icon-wrapper"><img {...LOGOMARK_IMG} alt="" /></span>
                Explore Courses
              </Link>
              <a href={withWhatsapp(WA_URL, whatsapp)} target="_blank" rel="noopener noreferrer" className="editorial-link">
                Speak to Admissions <span aria-hidden="true">&#8594;</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Our Story — Why We Started Novelle */}
      <section style={{ background: '#FAF6F0', padding: '96px 24px' }} id="story">
        <div className="container" style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))',
            gap: '56px',
            alignItems: 'start'
          }}>
            <div className="about-story-photo" style={{
              borderRadius: '28px',
              overflow: 'hidden',
              height: '460px',
              border: '1px solid rgba(197, 160, 89, 0.3)',
              boxShadow: '0 16px 48px rgba(99, 59, 44, 0.08)',
              background: '#F5EFE6'
            }}>
              <img 
                {...optimizedImg('/founders/al-novelle-founders.jpg', '(max-width: 768px) 100vw, 50vw')}
                alt="Dr. Azaiba Salim Kara and Dr. Seeta Yadav, founders of Al Novelle"
                style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 20%' }}
              />
              <div style={{
                position: 'absolute',
                bottom: '24px',
                left: '24px',
                right: '24px',
                background: 'rgba(255, 255, 255, 0.92)',
                backdropFilter: 'blur(16px)',
                borderRadius: '18px',
                padding: '18px 22px',
                border: '1px solid rgba(197, 160, 89, 0.3)'
              }}>
                <span style={{ fontSize: '10.5px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#986A3E', fontWeight: 700, display: 'block' }}>
                  OUR FOUNDING COMMITMENT
                </span>
                <strong style={{ fontSize: '15px', color: '#633b2c', fontFamily: '"Hedvig Letters Serif", Georgia, serif', fontWeight: 400 }}>
                  A Higher Standard for the UAE
                </strong>
              </div>
            </div>

            <div style={{ textAlign: 'left' }}>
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
                border: '1px solid rgba(197, 160, 89, 0.35)'
              }}>
                <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#c5a059', marginRight: '8px' }}></span>
                OUR STORY
              </span>

              <h2 style={{
                fontFamily: '"Hedvig Letters Serif", Georgia, serif',
                fontSize: 'clamp(2rem, 3.4vw, 2.9rem)',
                color: '#633b2c',
                fontWeight: 400,
                lineHeight: 1.2,
                margin: '0 0 12px 0',
                letterSpacing: '-0.02em'
              }}>
                Why We Started Al Novelle
              </h2>

              <p style={{ fontFamily: '"General Sans", sans-serif', fontSize: '12px', letterSpacing: '1.4px', textTransform: 'uppercase', color: '#986A3E', fontWeight: 600, lineHeight: 1.6, margin: '0 0 20px 0' }}>
                An idea born from experience. A vision built on education.
              </p>

              <div style={{ maxWidth: '600px', marginBottom: '28px' }}>
                <Prose paragraphs={storyParagraphs} size={15} />
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ background: '#FFFFFF', border: '1px solid rgba(197, 160, 89, 0.25)', padding: '6px 14px', borderRadius: '100px', fontSize: '12px', fontWeight: 600, color: '#633b2c' }}>
                  Skin Science
                </span>
                <span style={{ background: '#FFFFFF', border: '1px solid rgba(197, 160, 89, 0.25)', padding: '6px 14px', borderRadius: '100px', fontSize: '12px', fontWeight: 600, color: '#633b2c' }}>
                  Patient Safety
                </span>
                <span style={{ background: '#FFFFFF', border: '1px solid rgba(197, 160, 89, 0.25)', padding: '6px 14px', borderRadius: '100px', fontSize: '12px', fontWeight: 600, color: '#633b2c' }}>
                  Supervised Practice
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Vision & Mission — Clean, Refined Cards */}
      <section style={{ background: '#FAF8F5', padding: '96px 24px' }} id="vision-mission">
        <div className="container" style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
          
          <div style={{ textAlign: 'left', marginBottom: '48px', maxWidth: '780px' }}>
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
              VISION &amp; PURPOSE
            </span>

            <h2 style={{
              fontFamily: '"Hedvig Letters Serif", Georgia, serif',
              fontSize: 'clamp(2rem, 3.4vw, 2.9rem)',
              color: '#633b2c',
              fontWeight: 400,
              lineHeight: 1.2,
              margin: '0 0 12px 0',
              letterSpacing: '-0.02em'
            }}>
              Education That Translates into Clinical Capability
            </h2>
          </div>

          <div className="about-vm-grid">
            <article className="about-vm-card scroll-reveal reveal-delay-1">
              <span className="about-vm-label">Our Vision</span>
              <p className="about-vm-text">
                To be a leading centre of excellence in beauty and aesthetic education, shaping skilled, confident and future-ready professionals who elevate industry standards.
              </p>
            </article>

            <article className="about-vm-card scroll-reveal reveal-delay-2">
              <span className="about-vm-label">Our Mission</span>
              <p className="about-vm-text">
                To deliver quality, science-led and industry-relevant education through recognised qualifications, expert guidance and practical training, empowering individuals to excel in their professions.
              </p>
            </article>
          </div>

          <div className="about-values">
            <h3 className="about-values-title">Our Core Values</h3>
            <div className="about-values-grid">
              {coreValues.map(([name, line], i) => (
                <article key={name} className={`about-value scroll-reveal reveal-delay-${i + 1}`}>
                  <span className="about-value-number">{String(i + 1).padStart(2, '0')}</span>
                  <h4>{name}</h4>
                  <p>{line}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Founders Section — Beautiful Light Luxury Matching Homepage */}
      <section style={{ background: '#FAF6F0', padding: '96px 24px' }} id="founders">
        <div className="container" style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
          
          <div style={{ textAlign: 'left', marginBottom: '48px', maxWidth: '780px' }}>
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
              border: '1px solid rgba(197, 160, 89, 0.35)'
            }}>
              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#c5a059', marginRight: '8px' }}></span>
              THE PEOPLE BEHIND AL NOVELLE
            </span>

            <h2 style={{
              fontFamily: '"Hedvig Letters Serif", Georgia, serif',
              fontSize: 'clamp(1.45rem, 2.2vw, 1.95rem)',
              color: '#633b2c',
              fontWeight: 400,
              lineHeight: 1.25,
              margin: '0 0 10px 0',
              letterSpacing: '-0.015em'
            }}>
              Two Founders, One Shared Clinical Standard
            </h2>
            <p style={{ maxWidth: '680px', margin: 0, color: '#8c776e', fontSize: '15.5px', lineHeight: 1.65, fontWeight: 500 }}>
              Experienced aesthetic clinicians and clinical educators united by a commitment to responsible, science-backed learning in Abu Dhabi.
            </p>
          </div>

          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))', 
            gap: '32px' 
          }}>
            
            {/* Founder 1: Dr. Azaiba Salim Kara */}
            <article id="azaiba" className="about-founder-card scroll-reveal reveal-delay-1" style={{
              background: '#FFFFFF',
              borderRadius: '28px',
              padding: '40px 36px',
              border: '1px solid rgba(197, 160, 89, 0.35)',
              boxShadow: '0 12px 40px rgba(99, 59, 44, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              textAlign: 'left'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '22px', marginBottom: '22px', paddingBottom: '22px', borderBottom: '1px solid rgba(197, 160, 89, 0.22)' }}>
                <div style={{
                  width: '92px',
                  height: '92px',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  border: '2px solid #c5a059',
                  flexShrink: 0,
                  background: '#F5EFE6',
                  boxShadow: '0 6px 18px rgba(99, 59, 44, 0.08)'
                }}>
                  <img 
                    loading="lazy"
                    {...optimizedImg('/founders/dr-azaiba-salim-kara.jpg', '160px')}
                    alt="Dr. Azaiba Salim Kara" 
                    style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top' }} 
                  />
                </div>

                <div>
                  <span style={{
                    display: 'inline-block',
                    fontSize: '11px',
                    fontFamily: '"General Sans", sans-serif',
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    color: '#986A3E',
                    fontWeight: 700,
                    marginBottom: '4px'
                  }}>
                    Founder &amp; Managing Director
                  </span>
                  <h3 style={{
                    fontFamily: '"Hedvig Letters Serif", Georgia, serif',
                    fontSize: '23px',
                    color: '#633b2c',
                    fontWeight: 400,
                    margin: '0 0 6px 0'
                  }}>
                    Dr. Azaiba Salim Kara
                  </h3>
                  <p style={{ fontFamily: '"General Sans", sans-serif', fontSize: '12.5px', color: '#8c776e', margin: 0, fontWeight: 500 }}>
                    Clinical Aesthetic Expert · International Educator
                  </p>
                </div>
              </div>

              <Prose paragraphs={azaibaBio} size={14} />
            </article>

            {/* Founder 2: Dr. Seeta Yadav */}
            <article id="seeta" className="about-founder-card scroll-reveal reveal-delay-2" style={{
              background: '#FFFFFF',
              borderRadius: '28px',
              padding: '40px 36px',
              border: '1px solid rgba(197, 160, 89, 0.35)',
              boxShadow: '0 12px 40px rgba(99, 59, 44, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              textAlign: 'left'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '22px', marginBottom: '22px', paddingBottom: '22px', borderBottom: '1px solid rgba(197, 160, 89, 0.22)' }}>
                <div style={{
                  width: '92px',
                  height: '92px',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  border: '2px solid #c5a059',
                  flexShrink: 0,
                  background: '#F5EFE6',
                  boxShadow: '0 6px 18px rgba(99, 59, 44, 0.08)'
                }}>
                  <img 
                    loading="lazy"
                    {...optimizedImg('/founders/dr-seeta-yadav.jpg', '160px')}
                    alt="Dr. Seeta Yadav" 
                    style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top' }} 
                  />
                </div>

                <div>
                  <span style={{
                    display: 'inline-block',
                    fontSize: '11px',
                    fontFamily: '"General Sans", sans-serif',
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    color: '#986A3E',
                    fontWeight: 700,
                    marginBottom: '4px'
                  }}>
                    Co-Founder &amp; Academic Director
                  </span>
                  <h3 style={{
                    fontFamily: '"Hedvig Letters Serif", Georgia, serif',
                    fontSize: '23px',
                    color: '#633b2c',
                    fontWeight: 400,
                    margin: '0 0 6px 0'
                  }}>
                    Dr. Seeta Yadav
                  </h3>
                  <p style={{ fontFamily: '"General Sans", sans-serif', fontSize: '12.5px', color: '#8c776e', margin: 0, fontWeight: 500 }}>
                    Clinical Aesthetic Educator
                  </p>
                </div>
              </div>

              <Prose paragraphs={seetaBio} size={14} />
            </article>

          </div>
        </div>
      </section>

      {/* The Novelle Standard */}
      <section style={{ background: '#FAF8F5', padding: '96px 24px' }} className="about-standards-section">
        <div className="container" style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
          <div style={{ textAlign: 'left', marginBottom: '48px', maxWidth: '780px' }}>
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
              border: '1px solid rgba(197, 160, 89, 0.35)'
            }}>
              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#c5a059', marginRight: '8px' }}></span>
              THE AL NOVELLE STANDARD
            </span>
            <h2 style={{
              fontFamily: '"Hedvig Letters Serif", Georgia, serif',
              fontSize: 'clamp(2rem, 3.4vw, 2.9rem)',
              color: '#633b2c',
              fontWeight: 400,
              lineHeight: 1.2,
              margin: '0 0 12px 0',
              letterSpacing: '-0.02em'
            }}>
              Built Around Better Learning
            </h2>
            <p style={{ color: '#8c776e', fontSize: '15.5px', lineHeight: 1.65, margin: 0, fontWeight: 500 }}>
              Four cornerstones that guide every qualification and clinical workstation session at Al Novelle.
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '28px' }}>
            {standards.map(([number, title, body]) => (
              <article key={number} className="about-standard-card scroll-reveal" style={{
                background: '#FFFFFF',
                borderRadius: '24px',
                padding: '32px 28px',
                border: '1px solid rgba(197, 160, 89, 0.3)',
                boxShadow: '0 8px 24px rgba(99, 59, 44, 0.03)',
                textAlign: 'left'
              }}>
                <span style={{ color: '#c5a059', fontSize: '12px', fontWeight: 700, letterSpacing: '2px', display: 'block', marginBottom: '14px' }}>
                  {number}
                </span>
                <h3 style={{ fontFamily: '"Hedvig Letters Serif", Georgia, serif', fontSize: '20px', color: '#633b2c', fontWeight: 400, margin: '0 0 10px 0' }}>
                  {title}
                </h3>
                <p style={{ color: '#8c776e', fontSize: '14px', lineHeight: 1.65, margin: 0 }}>
                  {body}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Book Your Visit Today — Embedded Interactive Booking Form & Academy Photo */}
      <BookConsultation />

      <Footer />
      <WhatsAppButton />
    </main>
  );
}
