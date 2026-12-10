'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';

/**
 * /blog filter tabs + card grid (B-13). Markup and styles are the pre-CMS page's, unchanged; the
 * data now comes from Supabase via the server page. Filtering and paging happen here so the page
 * itself stays statically generated with 60 s revalidation.
 */

export type BlogCard = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  categories: string[];
  coverImage: string;
  coverAlt: string;
  readTime: string;
};

export const BLOG_PAGE_SIZE = 12;
const FALLBACK_COVER = '/uploads/blog-placeholder.svg';

export default function BlogIndex({ blogs, categories }: { blogs: BlogCard[]; categories: string[] }) {
  const [active, setActive] = useState('All');
  const [page, setPage] = useState(1);
  const tabs = ['All', ...categories];
  const filtered = active === 'All' ? blogs : blogs.filter((b) => b.categories.includes(active));
  const pageCount = Math.max(1, Math.ceil(filtered.length / BLOG_PAGE_SIZE));
  const shown = filtered.slice((page - 1) * BLOG_PAGE_SIZE, page * BLOG_PAGE_SIZE);

  return (
    <>
      {/* ── FILTER TABS ──────────────────────── */}
      <section style={{ background: '#FAF8F5', paddingBottom: '0', borderBottom: '1px solid rgba(197, 160, 89, 0.15)' }}>
        <div className="container">
          {/* `safe center` (globals.css .blog-chip-row): centred when the tabs fit, start-aligned
              and scrollable when they don't, so the first tabs are never pushed off-screen. */}
          <div className="blog-chip-row" style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '16px', paddingTop: '16px', whiteSpace: 'nowrap', WebkitOverflowScrolling: 'touch' }}>
            {tabs.map((cat) => (
              <button
                key={cat}
                onClick={() => {
                  setActive(cat);
                  setPage(1);
                }}
                aria-pressed={active === cat}
                style={{
                  background: active === cat ? '#633b2c' : '#FAF6F0',
                  border: active === cat ? '1px solid #633b2c' : '1px solid rgba(197, 160, 89, 0.2)',
                  color: active === cat ? '#FFFFFF' : '#633b2c',
                  padding: '10px 24px',
                  borderRadius: '100px',
                  fontSize: '13px',
                  fontFamily: '"General Sans", sans-serif',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.3s',
                }}
                onMouseEnter={(e) => {
                  if (active !== cat) {
                    e.currentTarget.style.background = '#FFFFFF';
                    e.currentTarget.style.borderColor = '#c5a059';
                  }
                }}
                onMouseLeave={(e) => {
                  if (active !== cat) {
                    e.currentTarget.style.background = '#FAF6F0';
                    e.currentTarget.style.borderColor = 'rgba(197, 160, 89, 0.2)';
                  }
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── BLOG GRID ────────────────────────── */}
      <section style={{ padding: '56px 0 80px' }}>
        <div className="container">
          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '80px 0', color: '#887B73' }}>No articles in this category yet.</div>
          ) : (
            <div className="blog-page-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '28px' }}>
              {shown.map((blog) => (
                <Link key={blog.id} href={`/blog/${blog.slug}`} style={{ textDecoration: 'none', display: 'block' }}>
                  <article
                    style={{
                      background: '#FFFFFF',
                      borderRadius: '20px',
                      overflow: 'hidden',
                      border: '1px solid rgba(0,0,0,0.05)',
                      boxShadow: '0 4px 20px rgba(74,55,40,0.05)',
                      display: 'flex',
                      flexDirection: 'column',
                      height: '100%',
                      transition: 'transform 0.35s cubic-bezier(0.16,1,0.3,1), box-shadow 0.35s ease',
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.transform = 'translateY(-6px)';
                      (e.currentTarget as HTMLElement).style.boxShadow = '0 16px 40px rgba(74,55,40,0.1)';
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
                      (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 20px rgba(74,55,40,0.05)';
                    }}
                  >
                    {/* Cover image */}
                    <div style={{ height: '220px', overflow: 'hidden', position: 'relative' }}>
                      <Image
                        src={blog.coverImage || FALLBACK_COVER}
                        alt={blog.coverAlt}
                        fill
                        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 400px"
                        unoptimized={(blog.coverImage || FALLBACK_COVER).endsWith('.svg')}
                        style={{ objectFit: 'cover', transition: 'transform 0.6s ease' }}
                        onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.04)')}
                        onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                      />
                      <span
                        style={{
                          position: 'absolute',
                          top: '16px',
                          left: '16px',
                          background: 'rgba(255,255,255,0.92)',
                          backdropFilter: 'blur(8px)',
                          color: '#9A7052',
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '4px 12px',
                          borderRadius: '100px',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {blog.category}
                      </span>
                    </div>

                    {/* Content */}
                    <div style={{ padding: '28px', display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
                      <div style={{ display: 'flex', gap: '12px', marginBottom: '14px', fontSize: '13px', color: '#c5a059', fontWeight: 600, fontFamily: '"General Sans", sans-serif' }}>
                        <span>{blog.readTime}</span>
                      </div>
                      <h2 style={{ fontSize: '22px', fontWeight: 400, color: '#633b2c', marginBottom: '12px', lineHeight: 1.35, fontFamily: '"Hedvig Letters Serif", Georgia, serif' }}>
                        {blog.title}
                      </h2>
                      <p style={{ fontSize: '15px', color: '#8c776e', lineHeight: 1.65, marginBottom: '24px', flexGrow: 1, fontFamily: '"General Sans", sans-serif', fontWeight: 500 }}>
                        {blog.excerpt}
                      </p>
                      <span style={{ color: '#c5a059', fontWeight: 600, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px', fontFamily: '"General Sans", sans-serif' }}>
                        Read Article
                        <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                          <path d="M2 6H10M7 3L10 6L7 9" stroke="var(--deep-gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                    </div>
                  </article>
                </Link>
              ))}
            </div>
          )}

          {pageCount > 1 && (
            <nav aria-label="Blog pages" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginTop: '48px', fontFamily: '"General Sans", sans-serif' }}>
              {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  onClick={() => {
                    setPage(n);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  aria-current={n === page ? 'page' : undefined}
                  aria-label={`Page ${n}`}
                  style={{
                    background: n === page ? '#633b2c' : '#FAF6F0',
                    border: n === page ? '1px solid #633b2c' : '1px solid rgba(197, 160, 89, 0.2)',
                    color: n === page ? '#FFFFFF' : '#633b2c',
                    minWidth: '44px',
                    height: '44px',
                    borderRadius: '100px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {n}
                </button>
              ))}
            </nav>
          )}
        </div>
      </section>
    </>
  );
}
