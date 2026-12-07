'use client';

import Image from 'next/image';
import { useState, type FormEvent } from 'react';
import { Alert, Button, Card, ConfirmDialog, EmptyState, Input, Table, Textarea, useToast } from '@/components/admin/ui';
import { saveErrorMessage, saveRequest, type SaveResult } from '@/components/admin/saveRequest';
import { ImageField, type ImageValue } from '@/components/admin/media';
import { slugify } from '@/lib/validation/common';

/** Authors, categories and tags (B-11): inline create, edit, delete with post count. */

export type TaxonomyKind = 'authors' | 'categories' | 'tags';
export type TaxonomyItem = {
  id: string;
  name: string;
  slug: string;
  postCount: number;
  bio?: string | null;
  photo_url?: string | null;
  photo_alt?: string | null;
};

const COPY: Record<TaxonomyKind, { singular: string; plural: string }> = {
  authors: { singular: 'author', plural: 'authors' },
  categories: { singular: 'category', plural: 'categories' },
  tags: { singular: 'tag', plural: 'tags' },
};

type Draft = { id: string | null; name: string; slug: string; slugTouched: boolean; bio: string; photo: ImageValue };
const empty = (): Draft => ({ id: null, name: '', slug: '', slugTouched: false, bio: '', photo: null });

export function TaxonomyManager({ kind, initialItems }: { kind: TaxonomyKind; initialItems: TaxonomyItem[] }) {
  const copy = COPY[kind];
  const toast = useToast();
  const [items, setItems] = useState(initialItems);
  const [draft, setDraft] = useState<Draft>(empty);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TaxonomyItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const isAuthor = kind === 'authors';

  function edit(item: TaxonomyItem) {
    setDraft({
      id: item.id,
      name: item.name,
      slug: item.slug,
      slugTouched: true,
      bio: item.bio ?? '',
      photo: item.photo_url ? { url: item.photo_url, alt: item.photo_alt ?? '' } : null,
    });
    setErrors({});
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setFormError(null);
    const payload: Record<string, unknown> = { name: draft.name, slug: draft.slug };
    if (isAuthor) {
      payload.bio = draft.bio;
      payload.photo_url = draft.photo?.url ?? null;
      payload.photo_alt = draft.photo?.alt ?? null;
    }
    let result: SaveResult;
    try {
      result = await saveRequest(draft.id ? `/api/admin/${kind}/${draft.id}` : `/api/admin/${kind}`, draft.id ? 'PATCH' : 'POST', payload);
    } catch (err) {
      setFormError(saveErrorMessage(err)); // the form keeps its values; its Save button is the retry
      return;
    } finally {
      setSaving(false);
    }
    const { res, data } = result;
    if (!res.ok) {
      setErrors(data.fieldErrors ?? {});
      if (!data.fieldErrors) setFormError(data.error ?? 'The change could not be saved.');
      return;
    }
    const item = data.item as TaxonomyItem;
    setItems((all) => {
      const next = draft.id ? all.map((i) => (i.id === item.id ? item : i)) : [...all, item];
      return next.sort((a, b) => a.name.localeCompare(b.name));
    });
    toast.show(draft.id ? `Saved ${item.name}.` : `Added ${item.name}.`);
    setDraft(empty());
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const res = await fetch(`/api/admin/${kind}/${pendingDelete.id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
    setDeleting(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.show(data.error ?? 'The item could not be deleted.', 'error');
    } else {
      setItems((all) => all.filter((i) => i.id !== pendingDelete.id));
      if (draft.id === pendingDelete.id) setDraft(empty());
      toast.show(`Deleted ${pendingDelete.name}.`);
    }
    setPendingDelete(null);
  }

  const err = (k: string) => errors[k] ?? null;

  return (
    <div className="adm-stack">
      <Card title={draft.id ? `Edit ${copy.singular}` : `Add ${copy.singular}`}>
        <form className="adm-stack" onSubmit={submit} noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}
          <div className="adm-form-grid">
            <Input
              label="Name"
              required
              value={draft.name}
              maxLength={isAuthor ? 120 : 80}
              error={err('name')}
              onChange={(e) => {
                const name = e.target.value;
                setDraft((d) => ({ ...d, name, slug: d.slugTouched ? d.slug : slugify(name) }));
              }}
            />
            <Input
              label="Slug"
              required
              value={draft.slug}
              hint="Used in links. Lowercase letters, numbers and hyphens."
              error={err('slug')}
              onChange={(e) => setDraft((d) => ({ ...d, slug: e.target.value, slugTouched: true }))}
              onBlur={() => setDraft((d) => ({ ...d, slug: slugify(d.slug) }))}
            />
          </div>
          {isAuthor && (
            <>
              <Textarea label="Bio" rows={3} maxLength={2000} value={draft.bio} error={err('bio')} onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))} />
              <ImageField label="Photo" value={draft.photo} error={err('photo_alt') ?? err('photo_url')} onChange={(photo) => setDraft((d) => ({ ...d, photo }))} />
            </>
          )}
          <div className="adm-row">
            <Button type="submit" loading={saving}>
              {draft.id ? 'Save changes' : `Add ${copy.singular}`}
            </Button>
            {draft.id && (
              <Button variant="ghost" onClick={() => setDraft(empty())}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      </Card>

      <Table
        caption={`All ${copy.plural}`}
        rows={items}
        rowKey={(i) => i.id}
        empty={<EmptyState title={`No ${copy.plural} yet`} description={`Add the first ${copy.singular} above.`} />}
        columns={[
          ...(isAuthor
            ? [
                {
                  key: 'photo',
                  header: 'Photo',
                  srOnlyHeader: true,
                  cell: (i: TaxonomyItem) =>
                    i.photo_url ? <Image src={i.photo_url} alt={i.photo_alt ?? ''} width={40} height={40} className="adm-avatar" /> : <span className="adm-avatar adm-avatar--empty" aria-hidden="true">{i.name.charAt(0)}</span>,
                },
              ]
            : []),
          { key: 'name', header: 'Name', cell: (i: TaxonomyItem) => <strong>{i.name}</strong> },
          { key: 'slug', header: 'Slug', cell: (i: TaxonomyItem) => <span className="adm-muted">{i.slug}</span> },
          { key: 'posts', header: 'Posts', cell: (i: TaxonomyItem) => i.postCount },
          {
            key: 'actions',
            header: 'Actions',
            srOnlyHeader: true,
            cell: (i: TaxonomyItem) => (
              <div className="adm-row">
                <Button size="sm" variant="secondary" onClick={() => edit(i)} aria-label={`Edit ${i.name}`}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPendingDelete(i)} aria-label={`Delete ${i.name}`}>
                  Delete
                </Button>
              </div>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete ${pendingDelete?.name ?? ''}?`}
        confirmLabel={`Delete ${copy.singular}`}
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      >
        {pendingDelete && pendingDelete.postCount > 0 ? (
          <span data-testid="delete-post-count">
            It is used by {pendingDelete.postCount} {pendingDelete.postCount === 1 ? 'post' : 'posts'}.{' '}
            {isAuthor ? 'Those posts will show no author.' : `It will be removed from ${pendingDelete.postCount === 1 ? 'that post' : 'those posts'}.`} The posts themselves are kept.
          </span>
        ) : (
          <span data-testid="delete-post-count">No posts use it.</span>
        )}
      </ConfirmDialog>
    </div>
  );
}
