import Link from 'next/link';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';

/** 404 for unknown, draft, scheduled or deleted articles; same look as the pre-CMS message. */
export default function ArticleNotFound() {
  return (
    <main style={{ background: 'var(--bg-primary)' }}>
      <Navigation />
      <div style={{ minHeight: '80vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '20px' }}>
        <h1 style={{ fontSize: '32px', color: 'var(--charcoal)', fontFamily: 'var(--font-heading)', fontWeight: 400 }}>Article Not Found</h1>
        <p style={{ color: 'var(--text-secondary)' }}>The article you are looking for does not exist or has been removed.</p>
        <Link href="/blog" className="btn-premium">Back to Blog</Link>
      </div>
      <Footer />
    </main>
  );
}
