import 'server-only';
import type { Session } from '@/lib/auth/session';
import { MAX_PUBLISHED_COURSES } from '@/lib/validation/course';

export type DashboardCounts = {
  postsPublished: number;
  postsScheduled: number;
  postsDraft: number;
  coursesPublished: number;
  coursesDraft: number;
  courseLimit: number;
};

export type ActivityItem = {
  id: string;
  kind: 'Post' | 'Course';
  title: string;
  status: 'Published' | 'Scheduled' | 'Draft';
  updatedAt: string;
};

/** Live counts for the dashboard (P2 admin shell). Runs as the signed-in staff user (RLS applies). */
export async function getDashboardData(session: Session): Promise<{ counts: DashboardCounts; activity: ActivityItem[] }> {
  const db = session.supabase;
  const now = new Date().toISOString();
  const head = { count: 'exact' as const, head: true };

  const [published, scheduled, drafts, coursesPublished, coursesDraft, recentPosts, recentCourses] = await Promise.all([
    db.from('posts').select('id', head).eq('status', 'published').lte('published_at', now),
    db.from('posts').select('id', head).eq('status', 'published').gt('published_at', now),
    db.from('posts').select('id', head).eq('status', 'draft'),
    db.from('courses').select('id', head).eq('status', 'published'),
    db.from('courses').select('id', head).eq('status', 'draft'),
    db.from('posts').select('id, title, status, published_at, updated_at').order('updated_at', { ascending: false }).limit(5),
    db.from('courses').select('id, title, status, published_at, updated_at').order('updated_at', { ascending: false }).limit(5),
  ]);

  const firstError = [published, scheduled, drafts, coursesPublished, coursesDraft, recentPosts, recentCourses].find((r) => r.error);
  if (firstError?.error) throw new Error(`dashboard: ${firstError.error.message}`);

  const statusOf = (row: { status: string; published_at: string | null }): ActivityItem['status'] =>
    row.status !== 'published' ? 'Draft' : row.published_at && row.published_at > now ? 'Scheduled' : 'Published';

  const activity: ActivityItem[] = [
    ...(recentPosts.data ?? []).map((r) => ({ id: r.id, kind: 'Post' as const, title: r.title, status: statusOf(r), updatedAt: r.updated_at })),
    ...(recentCourses.data ?? []).map((r) => ({ id: r.id, kind: 'Course' as const, title: r.title, status: statusOf(r), updatedAt: r.updated_at })),
  ]
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .slice(0, 5);

  return {
    counts: {
      postsPublished: published.count ?? 0,
      postsScheduled: scheduled.count ?? 0,
      postsDraft: drafts.count ?? 0,
      coursesPublished: coursesPublished.count ?? 0,
      coursesDraft: coursesDraft.count ?? 0,
      courseLimit: MAX_PUBLISHED_COURSES,
    },
    activity,
  };
}
