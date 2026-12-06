'use client';

import { useState } from 'react';

/**
 * Share row on the article page (B-13). Plain share links: no third-party scripts, no tracking
 * pixels. Copy link uses the Clipboard API and confirms with "Copied".
 */
const pill = {
  border: 'none',
  padding: '6px 16px',
  borderRadius: '100px',
  fontSize: '13px',
  fontWeight: 500,
  cursor: 'pointer',
  textDecoration: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  lineHeight: 'normal', // same height as the original <button> pills
  fontFamily: 'inherit',
} as const;

export default function ShareButtons({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      input.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  const links = [
    { label: 'WhatsApp', href: `https://wa.me/?text=${t}%20${u}`, bg: '#E7F8EE', fg: '#128C4A' },
    { label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}`, bg: '#E8F3FF', fg: '#1B74E4' },
    { label: 'X', href: `https://x.com/intent/post?url=${u}&text=${t}`, bg: '#F1F1F1', fg: '#111111' },
    { label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`, bg: '#E8F1FA', fg: '#0A66C2' },
  ];

  return (
    <div className="article-after" style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', borderTop: '1px solid rgba(0,0,0,0.06)', borderBottom: '1px solid rgba(0,0,0,0.06)', padding: '20px 0', marginTop: '48px' }}>
      <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--charcoal)' }}>Share this article:</span>
      <button type="button" onClick={() => void copy()} style={{ ...pill, background: 'var(--bg-secondary)', color: 'var(--charcoal)' }} aria-live="polite">
        {copied ? 'Copied' : 'Copy Link'}
      </button>
      {links.map((l) => (
        <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" style={{ ...pill, background: l.bg, color: l.fg }} aria-label={`Share on ${l.label}`}>
          {l.label}
        </a>
      ))}
    </div>
  );
}
