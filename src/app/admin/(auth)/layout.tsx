export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="adm-auth">
      <div className="adm-auth-card">
        <div className="adm-auth-head" aria-hidden="true">
          <span className="adm-brand-name">Al Novelle</span>
          <span className="adm-brand-sub">Website admin</span>
          <span className="adm-brand-rule" />
        </div>
        {children}
      </div>
    </main>
  );
}
