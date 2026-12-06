import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert, Badge, ButtonLink, EmptyState, PageHeader, Table } from '@/components/admin/ui';
import { Icon } from '@/components/admin/icons';
import { PostRowActions } from '@/components/admin/blog/PostRowActions';
import { requireAdminPage } from '@/lib/auth/session';
import { formatDateTime } from '@/lib/admin/format';
import { PostError, POST_STATES, listPostsAdmin, type PostListQuery, type PostListRow, type PostSort } from '@/lib/admin/posts';
import { listTaxonomy } from '@/lib/admin/taxonomy';
import { POST_STATE_LABELS, POST_STATE_TONES, type PostState } from '@/lib/blog/status';

export const metadata: Metadata = { title: 'Blog' };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function BlogListPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { session } = await requireAdminPage();
  const sp = await searchParams;
  const query: PostListQuery = {
    q: one(sp.q),
    state: (POST_STATES as string[]).includes(one(sp.state)) ? (one(sp.state) as PostState) : '',
    category: one(sp.category),
    author: one(sp.author),
    sort: (one(sp.sort) || 'updated') as PostSort,
    dir: one(sp.dir) === 'asc' ? 'asc' : 'desc',
    page: Number(one(sp.page)) || 1,
  };

  let result: Awaited<ReturnType<typeof listPostsAdmin>> | null = null;
  let loadError: string | null = null;
  const [categories, authors] = await Promise.all([
    listTaxonomy(session.supabase, 'categories').catch(() => []),
    listTaxonomy(session.supabase, 'authors').catch(() => []),
  ]);
  try {
    result = await listPostsAdmin(session.supabase, query);
  } catch (err) {
    if (!(err instanceof PostError)) throw err;
    loadError = err.message;
  }

  const href = (patch: Partial<Record<string, string | number>>) => {
    const params = new URLSearchParams();
    const merged = { q: query.q, state: query.state, category: query.category, author: query.author, sort: query.sort, dir: query.dir, page: query.page, ...patch };
    for (const [k, v] of Object.entries(merged)) {
      if (v === undefined || v === '' || (k === 'page' && Number(v) === 1) || (k === 'sort' && v === 'updated') || (k === 'dir' && v === 'desc')) continue;
      params.set(k, String(v));
    }
    const s = params.toString();
    return s ? `/admin/blog?${s}` : '/admin/blog';
  };

  const sortLink = (key: PostSort, label: string) => {
    const active = result?.sort === key;
    const nextDir = active && result?.dir === 'desc' ? 'asc' : 'desc';
    return (
      <Link href={href({ sort: key, dir: nextDir, page: 1 })} className="adm-sort" aria-sort={active ? (result?.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
        {label}
        {active ? (result?.dir === 'asc' ? ' ↑' : ' ↓') : ''}
      </Link>
    );
  };

  const filtered = Boolean(query.q || query.state || query.category || query.author);

  return (
    <>
      <PageHeader title="Blog" description="Write, schedule and publish articles." actions={<ButtonLink href="/admin/blog/new"><Icon name="plus" size={16} />New post</ButtonLink>} />

      <form className="adm-filters" method="get" action="/admin/blog" role="search" aria-label="Filter posts">
        <div className="adm-field">
          <label className="adm-label" htmlFor="f-q">Search</label>
          <input id="f-q" className="adm-input" type="search" name="q" defaultValue={query.q} placeholder="Title" />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="f-state">Status</label>
          <select id="f-state" className="adm-select" name="state" defaultValue={query.state}>
            <option value="">All</option>
            {POST_STATES.map((s) => (
              <option key={s} value={s}>{POST_STATE_LABELS[s]}</option>
            ))}
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="f-category">Category</label>
          <select id="f-category" className="adm-select" name="category" defaultValue={query.category}>
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="f-author">Author</label>
          <select id="f-author" className="adm-select" name="author" defaultValue={query.author}>
            <option value="">All</option>
            {authors.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>
        <input type="hidden" name="sort" value={query.sort} />
        <input type="hidden" name="dir" value={query.dir} />
        <div className="adm-row">
          <button type="submit" className="adm-btn adm-btn--secondary">Apply</button>
          {filtered && <Link href="/admin/blog" className="adm-btn adm-btn--ghost">Clear</Link>}
        </div>
      </form>

      {loadError || !result ? (
        <Alert tone="error">{loadError ?? 'Could not load posts.'}</Alert>
      ) : (
        <>
          <p className="adm-muted" aria-live="polite">
            {result.total} {result.total === 1 ? 'post' : 'posts'}
          </p>
          <Table<PostListRow>
            caption="Blog posts"
            rows={result.items}
            rowKey={(p) => p.id}
            empty={
              <EmptyState
                title={filtered ? 'No posts match these filters' : 'No posts yet'}
                action={filtered ? <ButtonLink variant="secondary" href="/admin/blog">Clear filters</ButtonLink> : <ButtonLink href="/admin/blog/new">Write the first post</ButtonLink>}
              />
            }
            columns={[
              {
                key: 'title',
                className: 'adm-col-title',
                header: sortLink('title', 'Title'),
                cell: (p) => (
                  <Link href={`/admin/blog/${p.id}`} className="adm-strong-link">
                    {p.title}
                  </Link>
                ),
              },
              {
                key: 'status',
                className: 'adm-col-nowrap',
                header: 'Status',
                cell: (p) => (
                  <span className="adm-stack-tight">
                    <Badge tone={POST_STATE_TONES[p.state]}>{POST_STATE_LABELS[p.state]}</Badge>
                    {p.state === 'scheduled' && <span className="adm-muted adm-small">{formatDateTime(p.published_at)}</span>}
                  </span>
                ),
              },
              { key: 'author', className: 'adm-col-hide-lg adm-col-nowrap', header: 'Author', cell: (p) => p.author?.name ?? <span className="adm-muted">—</span> },
              { key: 'categories', className: 'adm-col-hide-lg', header: 'Categories', cell: (p) => (p.categories.length ? p.categories.map((c) => c.name).join(', ') : <span className="adm-muted">—</span>) },
              { key: 'published', className: 'adm-col-hide-md adm-col-nowrap', header: sortLink('published', 'Publish date'), cell: (p) => formatDateTime(p.published_at) },
              {
                key: 'updated',
                className: 'adm-col-hide-sm adm-col-nowrap',
                header: sortLink('updated', 'Last updated'),
                cell: (p) => (
                  <span className="adm-stack-tight">
                    <span>{formatDateTime(p.updated_at)}</span>
                    {p.updatedBy && <span className="adm-muted adm-small">by {p.updatedBy}</span>}
                  </span>
                ),
              },
              { key: 'actions', className: 'adm-col-actions', header: 'Actions', srOnlyHeader: true, cell: (p) => <PostRowActions id={p.id} title={p.title} slug={p.slug} state={p.state} /> },
            ]}
          />
          {result.pageCount > 1 && (
            <nav className="adm-row" aria-label="Pages">
              {result.page > 1 ? <Link className="adm-btn adm-btn--secondary adm-btn--sm" href={href({ page: result.page - 1 })}>Previous</Link> : null}
              <span className="adm-muted">Page {result.page} of {result.pageCount}</span>
              {result.page < result.pageCount ? <Link className="adm-btn adm-btn--secondary adm-btn--sm" href={href({ page: result.page + 1 })}>Next</Link> : null}
            </nav>
          )}
        </>
      )}
    </>
  );
}
