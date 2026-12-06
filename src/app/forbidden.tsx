import type { Metadata } from 'next';
import { ButtonLink } from '@/components/admin/ui/Button';
import './admin/admin.css';

// forbidden() is only called from admin pages (requireAdminPage), so this uses the admin look.
export const metadata: Metadata = { title: 'Not allowed', robots: { index: false, follow: false } };

export default function Forbidden() {
  return (
    <div className="adm-root">
      <main className="adm-auth">
        <div className="adm-auth-card">
          <div className="adm-auth-head" aria-hidden="true">
            <span className="adm-brand-name">Al Novelle</span>
            <span className="adm-brand-sub">Website admin</span>
            <span className="adm-brand-rule" />
          </div>
          <div className="adm-auth-head">
            <h1>You don&apos;t have access to this page</h1>
            <p className="adm-muted">Your role doesn&apos;t include this section. Ask an admin if you need it.</p>
          </div>
          <ButtonLink href="/admin" block>
            Back to dashboard
          </ButtonLink>
        </div>
      </main>
    </div>
  );
}
