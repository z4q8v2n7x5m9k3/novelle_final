'use client';
import React from 'react';
import Link from 'next/link';
import { useSiteSettings } from '@/components/settings/SiteSettingsProvider';
import { addressLines, hoursLines, SECOND_PHONE, telHref } from '@/lib/settings/format';
import InstagramIcon, { instagramHandle } from '@/components/icons/InstagramIcon';

/** Contact details, hours and social links come from site settings (P5). */
export default function Footer() {
  const s = useSiteSettings();
  const [addressLine1, addressLine2] = addressLines(s.address);
  const social = Object.entries(s.social).filter((e): e is [string, string] => Boolean(e[1]));
  return (
    <footer className="site-footer" style={{ borderTop: '1px solid rgba(197, 160, 89, 0.2)' }}>
      <div className="container">
        {/* Main Footer Grid */}
        <div className="footer-grid">
          <div className="footer-brand">
            <img src="/logos/wordmark_%20gold1.svg" alt="Al Novelle" />
            <p className="footer-tagline">Elevating Skills. Empowering Futures.</p>
            <p>Practical aesthetic education shaped by clinical science, safety standards, and supervised training in Abu Dhabi.</p>
            <div className="footer-values">
              <span>CIBTAC Accredited Centre</span>
              <span>NCLC Certified, USA</span>
            </div>
          </div>

          <nav aria-label="Footer navigation">
            <h3>Explore</h3>
            <Link href="/">Home</Link>
            <Link href="/about">About Us</Link>
            <Link href="/courses">Course Catalogue</Link>
            <Link href="/gallery">Gallery</Link>
            <Link href="/blog">Blogs</Link>
            <Link href="/contact">Contact &amp; Admissions</Link>
          </nav>

          <div className="footer-contact">
            <h3>Get in Touch</h3>
            <p>{addressLine1}{addressLine2 && <><br />{addressLine2}</>}</p>
            <a href={telHref(s.phone)}>{s.phone}</a>
            <a href={telHref(SECOND_PHONE)}>{SECOND_PHONE}</a>
            <a href={`mailto:${s.email}`} style={{ color: '#845E35', fontWeight: 600 }}>{s.email}</a>
            {social.length > 0 && (
              <p className="footer-social" aria-label="Social profiles">
                {social.map(([network, url]) => network === 'instagram' ? (
                  <a key={network} href={url} target="_blank" rel="noopener noreferrer me" aria-label="Al Novelle on Instagram" className="footer-instagram">
                    <InstagramIcon size={18} brand />
                    {instagramHandle(url) ?? 'Instagram'}
                  </a>
                ) : (
                  <a key={network} href={url} target="_blank" rel="noopener noreferrer me" style={{ marginRight: '12px', textTransform: 'capitalize' }}>
                    {network === 'tiktok' ? 'TikTok' : network === 'linkedin' ? 'LinkedIn' : network === 'youtube' ? 'YouTube' : network}
                  </a>
                ))}
              </p>
            )}
          </div>

          <div className="footer-hours">
            <h3>Academy Hours</h3>
            {hoursLines(s.hours).map((line) => (
              <p key={line.days}>{line.days}<br /><strong>{line.time}</strong></p>
            ))}
          </div>
        </div>

        {/* Footer Bottom */}
        <div className="footer-bottom">
          <span>© 2026 Al Novelle Advanced Aesthetic Training LLC. Licence No. CN-6573432. All rights reserved.</span>
          <a className="footer-credit" href="https://repixelx.com" target="_blank" rel="noopener noreferrer" aria-label="Designed and developed by Repixelx Studio (opens repixelx.com)">
            <span>Designed &amp; developed by</span>
            <img src="/logos/repixelx-studio.png" alt="Repixelx Studio" width={846} height={227} loading="lazy" />
          </a>
        </div>
      </div>
    </footer>
  );
}
