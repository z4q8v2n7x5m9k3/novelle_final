/**
 * Branded error message for error.tsx and global-error.tsx. Depends on nothing but CSS (no settings,
 * data or context), so it still renders when those are what failed. Plain links: a full page load is
 * the safest way out of a broken state.
 */
const font = '"General Sans", sans-serif';
const button: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: '48px',
  padding: '12px 28px',
  borderRadius: '100px',
  fontFamily: font,
  fontSize: '14px',
  fontWeight: 600,
  textDecoration: 'none',
  cursor: 'pointer',
};

export default function ErrorPanel({ onRetry }: { onRetry: () => void }) {
  return (
    <main
      role="alert"
      data-testid="error-page"
      style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '48px 24px', textAlign: 'center', background: '#fdf7ef' }}
    >
      <div style={{ maxWidth: '560px' }}>
        <p style={{ fontFamily: font, fontSize: '12px', letterSpacing: '2px', fontWeight: 600, color: '#633b2c', textTransform: 'uppercase', margin: '0 0 16px' }}>
          Al Novelle
        </p>
        <h1 style={{ fontFamily: '"Hedvig Letters Serif", Georgia, serif', fontSize: 'clamp(2rem, 4vw, 2.8rem)', color: '#633b2c', fontWeight: 400, lineHeight: 1.2, margin: '0 0 16px' }}>
          Something went wrong
        </h1>
        <p style={{ fontFamily: font, fontSize: '16px', color: '#6f5a50', lineHeight: 1.7, margin: '0 0 32px' }}>
          Sorry, this page could not be loaded. Please try again in a moment.
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" onClick={onRetry} style={{ ...button, background: '#633b2c', color: '#fff', border: 'none' }}>
            Try again
          </button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full load on purpose, see above */}
          <a href="/" style={{ ...button, background: '#fff', color: '#633b2c', border: '1px solid rgba(197, 160, 89, 0.45)' }}>
            Back to the homepage
          </a>
        </div>
      </div>
    </main>
  );
}
