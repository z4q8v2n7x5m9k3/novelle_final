import type { Metadata } from 'next';
import Link from 'next/link';
import { NewEditorTitle } from '@/components/admin/EditorTitle';
import { PageHeader } from '@/components/admin/ui';
import { PostEditor } from '@/components/admin/blog/PostEditor';
import { requireAdminPage } from '@/lib/auth/session';
import { editorLookups } from '@/lib/admin/editor-data';
import { siteUrl } from '@/lib/seo/post';

export const metadata: Metadata = { title: 'New post' };

export default async function NewPostPage() {
  const { session } = await requireAdminPage();
  const lookups = await editorLookups(session.supabase);
  return (
    <>
      <PageHeader title={<NewEditorTitle noun="post" />} description={<Link href="/admin/blog">← All posts</Link>} />
      <PostEditor post={null} siteUrl={siteUrl()} {...lookups} />
    </>
  );
}
