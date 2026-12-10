'use client';
import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { LOGOMARK_IMG } from '@/lib/images/optimized';

/**
 * Homepage "Academy Insights" (B-13): the three newest live articles, passed in by the server
 * page (src/app/page.tsx) from Supabase. Markup unchanged from the pre-CMS component.
 */
export type BlogPreviewItem = {
  id: string;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  coverImage: string;
  coverAlt: string;
  date: string;
  readTime: string;
};

export default function BlogPreview({ blogs }: { blogs: BlogPreviewItem[] }) {
  if (blogs.length === 0) return null;

  return (
    <section 
      className="scroll-reveal blog-preview-section"
      style={{ 
        background: '#FAF8F5', 
        padding: '110px 24px',
        position: 'relative',
        overflow: 'hidden'
      }} 
      id="academy-insights"
    >
      <div style={{ maxWidth: '1260px', margin: '0 auto', padding: '0 24px' }}>
        
        {/* Unified Eyebrow Badge */}
        <div style={{ textAlign: 'left', marginBottom: '18px' }}>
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
            ACADEMY INSIGHTS
          </span>
        </div>

        {/* Header Block */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          gap: '24px',
          marginBottom: '48px',
          textAlign: 'left'
        }}>
          <div>
            <h2 style={{
              fontFamily: '"Hedvig Letters Serif", Georgia, serif',
              fontSize: 'clamp(1.75rem, 3.2vw, 2.75rem)',
              color: '#633b2c',
              fontWeight: 400,
              lineHeight: 1.15,
              maxWidth: '620px',
              margin: '0 0 10px 0',
              letterSpacing: '-0.02em'
            }}>
              Notes on Aesthetic Education &amp; Practice
            </h2>

            <p style={{
              fontFamily: '"General Sans", sans-serif',
              fontSize: '15px',
              color: '#7a6b63',
              lineHeight: 1.65,
              margin: 0,
              fontWeight: 450
            }}>
              Guidance on skin science, laser safety standards, and aesthetic careers in Abu Dhabi.
            </p>
          </div>

          <div>
            <Link 
              href="/blog"
              className="btn-premium-light"
            >
              <span className="btn-icon-wrapper"><img {...LOGOMARK_IMG} alt="" /></span>
              Explore All Insights
            </Link>
          </div>
        </div>

        {/* 3-Card Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))',
          gap: '24px',
          textAlign: 'left'
        }}>
          {blogs.slice(0, 3).map((blog) => (
            <Link 
              key={blog.id}
              href={`/blog/${blog.slug}`}
              style={{
                textDecoration: 'none',
                background: '#FFFFFF',
                borderRadius: '22px',
                overflow: 'hidden',
                border: '1px solid rgba(197, 160, 89, 0.22)',
                boxShadow: '0 8px 30px rgba(99, 59, 44, 0.04)',
                display: 'flex',
                flexDirection: 'column',
                transition: 'transform 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease'
              }}
              className="blog-inspiration-card"
            >
              {/* Photo */}
              <div style={{ position: 'relative', aspectRatio: '16 / 10', background: '#F5EFE6', overflow: 'hidden' }}>
                <Image
                  src={blog.coverImage || '/academy-images/laser-device-training.png'}
                  alt={blog.coverAlt}
                  fill
                  sizes="(max-width: 768px) 100vw, 400px"
                  style={{ objectFit: 'cover' }}
                />
                
                {/* Category Pill Tag */}
                <div style={{
                  position: 'absolute',
                  top: '14px',
                  left: '14px',
                  background: 'rgba(255, 255, 255, 0.94)',
                  backdropFilter: 'blur(8px)',
                  padding: '5px 12px',
                  borderRadius: '100px',
                  border: '1px solid rgba(197, 160, 89, 0.3)'
                }}>
                  <span style={{
                    fontSize: '10px',
                    fontFamily: '"General Sans", sans-serif',
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    color: '#986A3E',
                    fontWeight: 700
                  }}>
                    {blog.category}
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
                <span style={{
                  fontFamily: '"General Sans", sans-serif',
                  fontSize: '12px',
                  color: '#8a5f36',
                  fontWeight: 600,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  marginBottom: '10px'
                }}>
                  {blog.date} · {blog.readTime || '5 min read'}
                </span>

                <h3 style={{
                  fontFamily: '"Hedvig Letters Serif", Georgia, serif',
                  fontSize: '20px',
                  color: '#633b2c',
                  fontWeight: 400,
                  lineHeight: 1.3,
                  letterSpacing: '-0.01em',
                  margin: '0 0 12px 0'
                }}>
                  {blog.title}
                </h3>

                <p style={{
                  fontFamily: '"General Sans", sans-serif',
                  fontSize: '14px',
                  color: '#756860',
                  lineHeight: 1.6,
                  margin: '0 0 18px 0',
                  flexGrow: 1,
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden'
                }}>
                  {blog.excerpt}
                </p>

                <div style={{
                  paddingTop: '14px',
                  borderTop: '1px solid rgba(197, 160, 89, 0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: '#845E35',
                  fontFamily: '"General Sans", sans-serif',
                  fontSize: '13px',
                  fontWeight: 600,
                  marginTop: 'auto'
                }}>
                  <span>Read Article</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17L17 7"/><path d="M7 7h10v10"/></svg>
                </div>
              </div>
            </Link>
          ))}
        </div>

      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .blog-inspiration-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 16px 40px rgba(99, 59, 44, 0.08) !important;
          border-color: rgba(197, 160, 89, 0.5) !important;
        }
      `}} />
    </section>
  );
}
