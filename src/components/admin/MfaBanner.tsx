'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/admin/ui';

const KEY = 'novelle-admin-mfa-banner-dismissed';

/** Shown to users without two-step verification; dismissible for this browser session (A-05). */
export function MfaBanner() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    setVisible(window.sessionStorage.getItem(KEY) !== '1');
  }, []);
  if (!visible) return null;
  return (
    <Alert
      tone="info"
      action={
        <button
          type="button"
          className="adm-btn adm-btn--ghost adm-btn--sm"
          onClick={() => {
            window.sessionStorage.setItem(KEY, '1');
            setVisible(false);
          }}
        >
          Dismiss
        </button>
      }
    >
      <strong>Protect your account with two-step verification.</strong> It takes two minutes with an authenticator app.{' '}
      <Link className="adm-link" href="/admin/account#two-step">
        Set it up
      </Link>
    </Alert>
  );
}
