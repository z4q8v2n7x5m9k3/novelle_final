'use client';

import Image from 'next/image';
import Link from 'next/link';

/** "Related Insights" cards under an article (pre-CMS markup, data from Supabase). */
export type RelatedCard = { id: string; slug: string; title: string; excerpt: string; category: string; coverImage: string; coverAlt: string };

const FALLBACK_COVER = '/uploads/blog-placeholder.svg';

export default function RelatedPosts({ items }: { items: RelatedCard[] }) {
  if (items.length === 0) return null;
  return (
    <section style={{ padding: '64px 0 80px', borderTop: '1px solid rgba(0,0,0,0.05)' }}>
      <div className="container" style={{ maxWidth: '900px' }}>
        <h2 style={{ fontFamily: 'var(--font-heading)', fontWeight: 400, fontSize: '28px', color: 'var(--charcoal)', marginBottom: '32px', textAlign: 'center' }}>Related Insights</h2>
        <div className="related-post-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px' }}>
          {items.map((item) => (
            <Link key={item.id} href={`/blog/${item.slug}`} style={{ textDecoration: 'none' }}>
              <div
                style={{
                  background: '#FFFFFF',
                  borderRadius: '20px',
                  overflow: 'hidden',
                  border: '1px solid rgba(0,0,0,0.05)',
                  boxShadow: '0 4px 20px rgba(74,55,40,0.05)',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'all 0.3s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-4px)';
                  e.currentTarget.style.boxShadow = '0 12px 30px rgba(74,55,40,0.08)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = '0 4px 20px rgba(74,55,40,0.05)';
                }}
              >
                <div style={{ height: '180px', overflow: 'hidden', position: 'relative' }}>
                  <Image
                    src={item.coverImage || FALLBACK_COVER}
                    alt={item.coverAlt}
                    fill
                    sizes="(max-width: 768px) 100vw, 430px"
                    unoptimized={(item.coverImage || FALLBACK_COVER).endsWith('.svg')}
                    style={{ objectFit: 'cover' }}
                  />
                </div>
                <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
                  <span style={{ color: 'var(--deep-gold)', fontSize: '12px', fontWeight: 700, marginBottom: '8px', textTransform: 'uppercase' }}>{item.category}</span>
                  <h3 style={{ fontSize: '18px', fontWeight: 400, color: 'var(--charcoal)', marginBottom: '12px', fontFamily: 'var(--font-heading)', lineHeight: 1.3 }}>{item.title}</h3>
                  <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, flexGrow: 1, marginBottom: '16px' }}>{item.excerpt.slice(0, 100)}...</p>
                  <span style={{ color: 'var(--deep-gold)', fontWeight: 600, fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>Read Article →</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
