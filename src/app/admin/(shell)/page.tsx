import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert, Badge, Card, PageHeader, Table } from '@/components/admin/ui';
import { Icon, type IconName } from '@/components/admin/icons';
import { requireAdminPage } from '@/lib/auth/session';
import { getDashboardData, type ActivityItem } from '@/lib/admin/dashboard';
import { formatDateTime } from '@/lib/admin/format';

export const metadata: Metadata = { title: 'Dashboard' };

const STATUS_TONE: Record<ActivityItem['status'], 'success' | 'gold' | 'neutral'> = {
  Published: 'success',
  Scheduled: 'gold',
  Draft: 'neutral',
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { session, profile } = await requireAdminPage();
  const { counts, activity } = await getDashboardData(session);
  const params = await searchParams;
  const firstName = (profile.full_name || '').split(' ')[0];

  const stats: { label: string; value: number; icon: IconName; of?: number }[] = [
    { label: 'Published posts', value: counts.postsPublished, icon: 'check' },
    { label: 'Scheduled posts', value: counts.postsScheduled, icon: 'clock' },
    { label: 'Draft posts', value: counts.postsDraft, icon: 'edit' },
    { label: 'Published courses', value: counts.coursesPublished, icon: 'courses', of: counts.courseLimit },
    { label: 'Draft courses', value: counts.coursesDraft, icon: 'blog' },
  ];

  const quick: { href: string; label: string; icon: IconName }[] = [
    { href: '/admin/blog/new', label: 'Write a post', icon: 'plus' },
    { href: '/admin/courses', label: 'Edit courses', icon: 'courses' },
    { href: '/admin/media', label: 'Upload media', icon: 'media' },
    ...(profile.role === 'admin' ? [{ href: '/admin/users', label: 'Manage users', icon: 'users' as IconName }] : []),
  ];

  return (
    <>
      <PageHeader title={firstName ? `Welcome, ${firstName}` : 'Dashboard'} description="An overview of the website content." />
      {params.notice === 'password-updated' && <Alert tone="success">Your password has been updated.</Alert>}

      <section aria-labelledby="adm-stats-title">
        <h2 id="adm-stats-title" className="adm-sr-only">
          Content at a glance
        </h2>
        <div className="adm-grid">
          {stats.map((s) => (
            <div key={s.label} className="adm-card adm-stat" data-testid={`stat-${s.label.toLowerCase().replace(/\s+/g, '-')}`}>
              <div className="adm-stat-top">
                <p className="adm-stat-label">{s.label}</p>
                <span className="adm-stat-icon" aria-hidden="true">
                  <Icon name={s.icon} size={16} />
                </span>
              </div>
              <p className="adm-stat-value">
                {s.value}
                {s.of !== undefined && <small> of {s.of}</small>}
              </p>
              {s.of !== undefined && (
                <div className="adm-meter" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, Math.round((s.value / Math.max(1, s.of)) * 100))}%` }} />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <Card title="Quick actions" labelledBy="adm-quick-title">
        <div className="adm-quick">
          {quick.map((q) => (
            <Link key={q.href} href={q.href}>
              <Icon name={q.icon} size={18} />
              <span>{q.label}</span>
              <Icon name="arrowRight" size={16} />
            </Link>
          ))}
        </div>
      </Card>

      <Card title="Recent activity" labelledBy="adm-activity-title">
        <Table
          caption="Last five updated posts and courses"
          rows={activity}
          rowKey={(r) => `${r.kind}-${r.id}`}
          empty={<p className="adm-muted">No content has been edited yet.</p>}
          columns={[
            { key: 'title', className: 'adm-col-title', header: 'Title', cell: (r) => <span className="adm-strong-link">{r.title}</span> },
            { key: 'kind', className: 'adm-col-hide-sm', header: 'Type', cell: (r) => <span className="adm-muted">{r.kind}</span> },
            { key: 'status', header: 'Status', cell: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge> },
            { key: 'updated', className: 'adm-col-nowrap adm-col-hide-sm', header: 'Last updated', cell: (r) => formatDateTime(r.updatedAt) },
          ]}
        />
      </Card>
    </>
  );
}
