'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ButtonLink, Button, ConfirmDialog, useToast } from '@/components/admin/ui';
import { Icon } from '@/components/admin/icons';
import type { PostState } from '@/lib/blog/status';

/** Row actions on /admin/blog: edit, view live, preview, duplicate as draft, delete. */
export function PostRowActions({ id, title, slug, state }: { id: string; title: string; slug: string; state: PostState }) {
  const router = useRouter();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<'delete' | 'duplicate' | null>(null);

  async function duplicate() {
    setBusy('duplicate');
    const res = await fetch(`/api/admin/posts/${id}/duplicate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      toast.show(data.error ?? 'The post could not be duplicated.', 'error');
      return;
    }
    toast.show('Copy created as a draft.');
    router.push(`/admin/blog/${data.post.id}`);
  }

  async function remove() {
    setBusy('delete');
    const res = await fetch(`/api/admin/posts/${id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
    setBusy(null);
    setConfirming(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.show(data.error ?? 'The post could not be deleted.', 'error');
      return;
    }
    toast.show(`Deleted "${title}".`);
    router.refresh();
  }

  return (
    <div className="adm-row adm-row--tight">
      <ButtonLink size="sm" variant="secondary" href={`/admin/blog/${id}`}>
        Edit
      </ButtonLink>
      {state === 'published' ? (
        <a className="adm-btn adm-btn--ghost adm-btn--sm adm-btn--icon" href={`/blog/${slug}`} target="_blank" rel="noopener noreferrer" aria-label="View live" title="View live">
          <Icon name="external" size={16} />
        </a>
      ) : (
        <a className="adm-btn adm-btn--ghost adm-btn--sm adm-btn--icon" href={`/api/admin/preview?type=post&id=${id}`} target="_blank" rel="noopener noreferrer" aria-label="Preview" title="Preview">
          <Icon name="eye" size={16} />
        </a>
      )}
      <Button size="sm" variant="ghost" className="adm-btn--icon" onClick={() => void duplicate()} loading={busy === 'duplicate'} aria-label="Duplicate" title="Duplicate">
        {busy !== 'duplicate' && <Icon name="copy" size={16} />}
      </Button>
      <Button size="sm" variant="ghost" className="adm-btn--icon adm-btn--danger-ghost" onClick={() => setConfirming(true)} aria-label={`Delete ${title}`} title="Delete">
        <Icon name="trash" size={16} />
      </Button>
      <ConfirmDialog
        open={confirming}
        title={`Delete "${title}"?`}
        confirmLabel="Delete post"
        busy={busy === 'delete'}
        onConfirm={() => void remove()}
        onCancel={() => setConfirming(false)}
      >
        {state === 'published' ? 'It is live now: its page will return "not found" and it leaves the blog and sitemap. ' : ''}This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}
