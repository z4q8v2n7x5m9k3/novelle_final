import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/admin/ui';
import { PostEditor } from '@/components/admin/blog/PostEditor';
import { requireAdminPage } from '@/lib/auth/session';
import { editorLookups } from '@/lib/admin/editor-data';
import { getPostForEdit } from '@/lib/admin/posts';
import { siteUrl } from '@/lib/seo/post';

export const metadata: Metadata = { title: 'Edit post' };

export default async function EditPostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session } = await requireAdminPage();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [post, lookups] = await Promise.all([getPostForEdit(session.supabase, id), editorLookups(session.supabase)]);
  if (!post) notFound();
  return (
    <>
      <PageHeader title="Edit post" description={<Link href="/admin/blog">← All posts</Link>} />
      <PostEditor post={post} siteUrl={siteUrl()} justCreated={sp.created === '1'} {...lookups} />
    </>
  );
}
