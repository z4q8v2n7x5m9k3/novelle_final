import Navigation from '@/components/Navigation';
import BookConsultation from '@/components/BookConsultation';
import Footer from '@/components/Footer';
import BlogIndex from '@/components/blog/BlogIndex';
import { getPostSummaries, getPublicCategories } from '@/lib/data/public';
import { orderCategories, toCard } from '@/lib/blog/public-view';
import { optimizedBackground } from '@/lib/images/optimized';

/**
 * /blog (B-13): live articles from Supabase, same design as before. Statically generated and
 * revalidated every 60 s, so scheduled posts appear without a redeploy (B-05, DECISIONS #52).
 */
export const revalidate = 60;

export default async function BlogPage() {
  const [posts, categories] = await Promise.all([getPostSummaries(), getPublicCategories()]);
  const blogs = posts.map(toCard);

  return (
    <main style={{ background: '#FAF8F5' }}>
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
              ACADEMY BLOGS &amp; INSIGHTS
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
              Insights from Al Novelle Academy
            </h1>

            <p style={{
              fontFamily: '"General Sans", sans-serif',
              fontSize: '15.5px',
              color: '#8c776e',
              lineHeight: 1.65,
              margin: 0,
              fontWeight: 500
            }}>
              Thoughtful guidance on aesthetic learning, clinical safety, professional growth, and the future of aesthetic education in the UAE.
            </p>
          </div>
        </div>
      </section>

      <BlogIndex blogs={blogs} categories={orderCategories(categories.map((c) => c.name))} />

      {/* Book Your Visit Today — Embedded Interactive Booking Form & Academy Photo */}
      <BookConsultation />

      <Footer />
    </main>
  );
}
