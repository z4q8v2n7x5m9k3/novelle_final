import type { ReactNode } from 'react';

/** Inline status message. Errors use role="alert" so screen readers announce them. */
export function Alert({ tone = 'info', children, action }: { tone?: 'info' | 'error' | 'success'; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={`adm-alert adm-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <div className="adm-alert-body">{children}</div>
      {action}
    </div>
  );
}
