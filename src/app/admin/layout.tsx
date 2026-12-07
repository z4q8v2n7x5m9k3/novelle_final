import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { connection } from 'next/server';
import './admin.css';

// Admin UI typeface: self-hosted by next/font at build time (no runtime request to Google).
// The brand serif (Hedvig Letters Serif) stays for page titles and key figures.
// preload: false — otherwise Next preloads this admin-only font on every public page too (P6).
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--adm-font-sans', preload: false });

// The admin is never indexed (P2 spec). proxy.ts also sends X-Robots-Tag on every /admin response.
export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s | Al Novelle Admin' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  alternates: { canonical: null },
  openGraph: null,
  twitter: null,
};

export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // render every admin page per request, so its scripts carry the CSP nonce
  return <div className={`adm-root ${inter.variable}`}>{children}</div>;
}
