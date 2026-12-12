'use client';
import React, { useState, useEffect } from 'react';
import { LOGOMARK_IMG } from '@/lib/images/optimized';

const SEEN_KEY = 'novelle-loader-seen';

/**
 * First-visit loading screen: the logomark inside a turning ring on a soft gradient, lifted away
 * like a shutter (a gold panel follows the cream one). Shown once per browser session.
 */
export default function LoadingScreen() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem(SEEN_KEY) === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.body.classList.add('loaded');
      return;
    }

    setVisible(true);
    document.body.style.overflow = 'hidden';
    document.body.classList.remove('loaded');

    let removeTimer: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      // Marked as seen only once it has played, so an effect that is set up twice still finishes.
      sessionStorage.setItem(SEEN_KEY, 'true');
      setLeaving(true);
      document.body.style.overflow = '';
      document.body.classList.add('loaded');
      removeTimer = setTimeout(() => setVisible(false), 1300);
    }, 1700);

    return () => {
      clearTimeout(timer);
      if (removeTimer) clearTimeout(removeTimer);
      document.body.style.overflow = '';
    };
  }, []);

  if (!visible) return null;

  return (
    <div className={`loader-screen${leaving ? ' is-leaving' : ''}`} aria-hidden="true">
      <style dangerouslySetInnerHTML={{__html: `
        .loader-screen { position: fixed; inset: 0; z-index: 999999; overflow: hidden; pointer-events: auto; }
        .loader-screen.is-leaving { pointer-events: none; }
        .loader-panel { position: absolute; inset: 0; will-change: transform; transition: transform 0.95s cubic-bezier(0.76, 0, 0.24, 1); }
        .loader-panel-back { background: linear-gradient(160deg, #d9bd84 0%, #c5a059 55%, #a9823f 100%); transition-delay: 0.14s; }
        .loader-panel-front {
          display: grid; place-items: center;
          background: radial-gradient(120% 90% at 50% 38%, #fffdf9 0%, #faf3e7 48%, #f0dfc0 100%);
        }
        .loader-screen.is-leaving .loader-panel { transform: translate3d(0, -101%, 0); }
        .loader-mark { position: relative; width: 108px; height: 108px; display: grid; place-items: center; animation: loader-pop 0.9s cubic-bezier(0.16, 1, 0.3, 1) both; transition: opacity 0.35s ease, transform 0.5s ease; }
        .loader-screen.is-leaving .loader-mark { opacity: 0; transform: scale(0.94); }
        .loader-mark::before {
          content: ''; position: absolute; inset: 0; border-radius: 50%;
          border: 1.5px solid rgba(197, 160, 89, 0.22); border-top-color: #c5a059;
          animation: loader-spin 1.15s cubic-bezier(0.5, 0.15, 0.5, 0.85) infinite;
        }
        .loader-mark img { width: 60px; height: 60px; object-fit: contain; filter: drop-shadow(0 10px 22px rgba(99, 59, 44, 0.14)); }
        @keyframes loader-spin { to { transform: rotate(360deg); } }
        @keyframes loader-pop { from { opacity: 0; transform: scale(0.84); } to { opacity: 1; transform: none; } }
        /* Fade the page in. Opacity only: any transform on <main>, even translateY(0), makes it the
           containing block for position: fixed and the nav bar then scrolls away with the page. */
        main {
          opacity: 0;
          transition: opacity 0.9s cubic-bezier(0.22, 1, 0.36, 1);
        }
        body.loaded main {
          opacity: 1;
        }
      `}} />
      <div className="loader-panel loader-panel-back" />
      <div className="loader-panel loader-panel-front">
        <div className="loader-mark">
          <img {...LOGOMARK_IMG} fetchPriority="high" alt="" />
        </div>
      </div>
    </div>
  );
}
