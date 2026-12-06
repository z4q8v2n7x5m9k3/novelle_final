import type { Metadata } from 'next';
import './admin.css';

// The admin is never indexed (P2 spec). proxy.ts also sends X-Robots-Tag on every /admin response.
export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s | Al Novelle Admin' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  alternates: { canonical: null },
  openGraph: null,
  twitter: null,
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="adm-root">{children}</div>;
}
