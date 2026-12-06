import Link from 'next/link';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';

/** Unknown, draft or unpublished course (C-09): 404 in the site's design. */
export default function CourseNotFound() {
  return (
    <main style={{ background: '#FAF6F0' }}>
      <Navigation />
      <section style={{ padding: '180px 0 120px', textAlign: 'center' }}>
        <div className="container" style={{ maxWidth: '640px' }}>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontWeight: 400, color: '#633b2c', fontSize: 'clamp(2rem, 3.4vw, 2.8rem)', margin: '0 0 16px' }}>
            This course is not available
          </h1>
          <p style={{ fontFamily: 'var(--font-body)', color: '#8c776e', fontSize: '16px', lineHeight: 1.65, margin: '0 0 28px' }}>
            It may have been renamed or is no longer offered. Browse the current programmes instead.
          </p>
          <Link href="/courses" className="btn-premium" style={{ padding: '4px 24px' }}>
            View all courses
          </Link>
        </div>
      </section>
      <Footer />
    </main>
  );
}
