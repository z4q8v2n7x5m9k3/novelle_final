'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/admin/ui';
import { Icon } from '@/components/admin/icons';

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
      icon={<Icon name="shield" size={18} />}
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
      <strong>Turn on two-step verification</strong> to protect your account. It takes two minutes.{' '}
      <Link className="adm-link" href="/admin/account#two-step">
        Set it up
      </Link>
    </Alert>
  );
}
