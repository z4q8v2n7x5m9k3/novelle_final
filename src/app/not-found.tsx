import type { Metadata } from 'next';
import Link from 'next/link';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';

/**
 * 404 page (S-03, P5). Returned with status 404 and noindex for unknown URLs, unknown course and
 * article slugs, drafts and scheduled posts. Same navigation, footer, fonts and colours as the
 * rest of the site, with ways back to the courses and the blog.
 */
export const metadata: Metadata = {
  title: { absolute: 'Page not found | Al Novelle' },
  description: 'The page you were looking for could not be found. Browse Al Novelle’s aesthetic training courses or read the latest articles.',
  // Next.js adds <meta name="robots" content="noindex"> to every 404 response itself.
};

const linkStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '48px',
  padding: '12px 28px',
  borderRadius: '100px',
  fontFamily: '"General Sans", sans-serif',
  fontSize: '14px',
  fontWeight: 600,
  textDecoration: 'none',
};

export default function NotFound() {
  return (
    <main style={{ background: 'var(--bg-primary)' }}>
      <Navigation />
      <section
        className="no-scroll-reveal"
        style={{ padding: '180px 24px 120px', textAlign: 'center' }}
        data-testid="not-found"
      >
        <div style={{ maxWidth: '640px', margin: '0 auto' }}>
          <span
            style={{
              display: 'inline-block',
              fontFamily: '"General Sans", sans-serif',
              fontSize: '12px',
              letterSpacing: '2px',
              fontWeight: 700,
              color: '#633b2c',
              textTransform: 'uppercase',
              marginBottom: '16px',
            }}
          >
            Error 404
          </span>
          <h1
            style={{
              fontFamily: '"Hedvig Letters Serif", Georgia, serif',
              fontSize: 'clamp(2rem, 4vw, 2.8rem)',
              color: '#633b2c',
              fontWeight: 400,
              lineHeight: 1.2,
              margin: '0 0 16px',
            }}
          >
            We couldn’t find that page
          </h1>
          <p style={{ fontFamily: '"General Sans", sans-serif', fontSize: '16px', color: '#6f5a50', lineHeight: 1.7, margin: '0 0 32px' }}>
            The link may be out of date, or the page may have moved. These will help you find what you need.
          </p>
          <nav aria-label="Helpful links" style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href="/courses" style={{ ...linkStyle, background: '#633b2c', color: '#fff' }}>
              Browse our courses
            </Link>
            <Link href="/blog" style={{ ...linkStyle, background: '#fff', color: '#633b2c', border: '1px solid rgba(197, 160, 89, 0.45)' }}>
              Read the blog
            </Link>
            <Link href="/" style={{ ...linkStyle, background: 'transparent', color: '#633b2c' }}>
              Back to the homepage
            </Link>
          </nav>
        </div>
      </section>
      <Footer />
    </main>
  );
}
