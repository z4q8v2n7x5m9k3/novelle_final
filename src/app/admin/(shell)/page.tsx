import type { Metadata } from 'next';
import { Alert, Badge, ButtonLink, Card, PageHeader, Table } from '@/components/admin/ui';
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

  const stats = [
    { label: 'Published posts', value: counts.postsPublished },
    { label: 'Scheduled posts', value: counts.postsScheduled },
    { label: 'Draft posts', value: counts.postsDraft },
    { label: 'Published courses', value: `${counts.coursesPublished} of ${counts.courseLimit}` },
    { label: 'Draft courses', value: counts.coursesDraft },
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
            <div key={s.label} className="adm-card" data-testid={`stat-${s.label.toLowerCase().replace(/\s+/g, '-')}`}>
              <p className="adm-stat-value">{s.value}</p>
              <p className="adm-stat-label">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      <Card title="Quick actions" labelledBy="adm-quick-title">
        <div className="adm-row">
          <ButtonLink href="/admin/blog">Write a post</ButtonLink>
          <ButtonLink href="/admin/courses" variant="secondary">
            Edit courses
          </ButtonLink>
          <ButtonLink href="/admin/media" variant="secondary">
            Upload media
          </ButtonLink>
          {profile.role === 'admin' && (
            <ButtonLink href="/admin/users" variant="secondary">
              Manage users
            </ButtonLink>
          )}
        </div>
      </Card>

      <Card title="Recent activity" labelledBy="adm-activity-title">
        <Table
          caption="Last five updated posts and courses"
          rows={activity}
          rowKey={(r) => `${r.kind}-${r.id}`}
          empty={<p className="adm-muted">No content has been edited yet.</p>}
          columns={[
            { key: 'title', header: 'Title', cell: (r) => r.title },
            { key: 'kind', header: 'Type', cell: (r) => r.kind },
            { key: 'status', header: 'Status', cell: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge> },
            { key: 'updated', header: 'Last updated', cell: (r) => formatDateTime(r.updatedAt) },
          ]}
        />
      </Card>
    </>
  );
}
