import type { ReactNode } from 'react';

/** Inline status message. Errors use role="alert" so screen readers announce them. */
export function Alert({ tone = 'info', children, action, icon }: { tone?: 'info' | 'error' | 'success'; children: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className={`adm-alert adm-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {icon && <span className="adm-alert-icon">{icon}</span>}
      <div className="adm-alert-body">{children}</div>
      {action}
    </div>
  );
}
