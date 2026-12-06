'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Input, Select, Textarea, useToast } from '@/components/admin/ui';
import { ImageField, type ImageValue } from '@/components/admin/media';
import { formatDateTime } from '@/lib/admin/format';
import { POST_STATE_LABELS, POST_STATE_TONES, postState } from '@/lib/blog/status';
import { DUBAI_LABEL, dubaiLocalToUtcIso, utcIsoToDubaiLocal } from '@/lib/time/dubai';
import { slugify } from '@/lib/validation/common';
import { RichTextEditor } from './RichTextEditor';
import { SeoPanel } from './SeoPanel';
import { TermPicker, type Term } from './TermPicker';

/**
 * Post editor (B-01..B-12, S-01, S-02). State lives here; every save goes to /api/admin/posts,
 * which validates, sanitises and stores post + terms in one transaction. Saves carry the
 * updated_at the editor loaded, so a concurrent edit returns 409 instead of being overwritten.
 */

export type EditorPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content_html: string;
  featured_image_url: string | null;
  featured_image_alt: string | null;
  author_id: string | null;
  status: string;
  published_at: string | null;
  updated_at: string;
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  robots_index: boolean;
  robots_follow: boolean;
  category_ids: string[];
  tag_ids: string[];
};

type Saved = { id: string; slug: string; status: string; published_at: string | null; updated_at: string };

type Form = {
  title: string;
  slug: string;
  slugTouched: boolean;
  content_html: string;
  excerpt: string;
  featured: ImageValue;
  author_id: string;
  category_ids: string[];
  tag_ids: string[];
  seo_title: string;
  seo_description: string;
  canonical_url: string;
  robots_index: boolean;
  robots_follow: boolean;
  publishLocal: string;
};

type Action = 'draft' | 'publish' | 'schedule' | 'update' | 'unpublish';

function formFrom(post: EditorPost | null): Form {
  return {
    title: post?.title ?? '',
    slug: post?.slug ?? '',
    slugTouched: Boolean(post),
    content_html: post?.content_html ?? '',
    excerpt: post?.excerpt ?? '',
    featured: post?.featured_image_url ? { url: post.featured_image_url, alt: post.featured_image_alt ?? '' } : null,
    author_id: post?.author_id ?? '',
    category_ids: post?.category_ids ?? [],
    tag_ids: post?.tag_ids ?? [],
    seo_title: post?.seo_title ?? '',
    seo_description: post?.seo_description ?? '',
    canonical_url: post?.canonical_url ?? '',
    robots_index: post?.robots_index ?? true,
    robots_follow: post?.robots_follow ?? true,
    publishLocal: utcIsoToDubaiLocal(post?.published_at),
  };
}

/** What counts for "unsaved changes" (slugTouched is UI-only). */
function fingerprint(f: Form): string {
  const { slugTouched: _ignored, ...rest } = f;
  void _ignored;
  return JSON.stringify(rest);
}

function textOf(html: string): string {
  if (typeof window === 'undefined' || !html) return '';
  return new DOMParser().parseFromString(html, 'text/html').body.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

type Backup = { form: Form; savedAt: string; baseUpdatedAt: string | null };
const backupKey = (id: string | null) => `novelle:post-backup:${id ?? 'new'}`;

export function PostEditor({
  post,
  authors,
  categories: initialCategories,
  tags: initialTags,
  siteUrl,
  justCreated = false,
}: {
  post: EditorPost | null;
  authors: { id: string; name: string }[];
  categories: Term[];
  tags: Term[];
  siteUrl: string;
  justCreated?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const ids = { title: useId(), body: useId(), bodyError: useId(), excerpt: useId(), date: useId() };

  const [form, setForm] = useState<Form>(() => formFrom(post));
  const [baseline, setBaseline] = useState<string>(() => fingerprint(formFrom(post)));
  const [saved, setSaved] = useState<Saved | null>(
    post ? { id: post.id, slug: post.slug, status: post.status, published_at: post.published_at, updated_at: post.updated_at } : null,
  );
  const [categories, setCategories] = useState(initialCategories);
  const [tags, setTags] = useState(initialTags);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [conflict, setConflict] = useState<{ action: Action } | null>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [slugCheck, setSlugCheck] = useState<{ slug: string; available: boolean; message: string | null } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const dirty = fingerprint(form) !== baseline;
  const state = saved ? postState(saved, now) : 'draft';
  const isLive = state === 'published';
  const scheduledIso = dubaiLocalToUtcIso(form.publishLocal);
  const scheduleInFuture = Boolean(scheduledIso && Date.parse(scheduledIso) > now + 30_000);
  const bodyText = useMemo(() => textOf(form.content_html), [form.content_html]);

  // Keep "Scheduled" -> "Published" honest while the page stays open.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  const createdShown = useRef(false);
  useEffect(() => {
    if (!justCreated || createdShown.current) return; // once, even when effects run twice (Strict Mode)
    createdShown.current = true;
    toast.show('Post created.');
    // Drop ?created=1 so a reload does not show the message again.
    router.replace(`/admin/blog/${post?.id}`, { scroll: false });
  }, [justCreated, post?.id, router, toast]);

  const set = useCallback(<K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value })), []);

  // ---- localStorage backup + restore prompt ------------------------------------------------
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(backupKey(post?.id ?? null));
      if (!raw) return;
      const b = JSON.parse(raw) as Backup;
      if (fingerprint(b.form) !== fingerprint(formFrom(post))) setBackup(b);
      else window.localStorage.removeItem(backupKey(post?.id ?? null));
    } catch {
      /* unreadable backup: ignore */
    }
  }, [post]);

  useEffect(() => {
    if (!dirty || backup) return;
    const t = window.setTimeout(() => {
      try {
        const b: Backup = { form, savedAt: new Date().toISOString(), baseUpdatedAt: saved?.updated_at ?? null };
        window.localStorage.setItem(backupKey(saved?.id ?? null), JSON.stringify(b));
      } catch {
        /* storage full or blocked: the backup is best-effort */
      }
    }, 800);
    return () => window.clearTimeout(t);
  }, [form, dirty, backup, saved]);

  const clearBackup = useCallback((id: string | null) => {
    try {
      window.localStorage.removeItem(backupKey(id));
      window.localStorage.removeItem(backupKey(null));
    } catch {
      /* ignore */
    }
  }, []);

  // ---- unsaved-changes warning ------------------------------------------------------------
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      if (!window.confirm('You have unsaved changes. Leave this page without saving?')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);

  // ---- live slug check ----------------------------------------------------------------------
  useEffect(() => {
    const slug = form.slug.trim();
    if (!slug || slug === saved?.slug) {
      setSlugCheck(null);
      return;
    }
    const ctrl = new AbortController();
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/posts/slug-check?slug=${encodeURIComponent(slug)}&id=${saved?.id ?? ''}`, { signal: ctrl.signal });
        const data = await res.json();
        if (res.ok) setSlugCheck({ slug, available: Boolean(data.available), message: data.message ?? null });
      } catch {
        /* aborted or offline: the save will still check */
      }
    }, 350);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [form.slug, saved?.slug, saved?.id]);

  // ---- save -------------------------------------------------------------------------------
  function payloadFor(action: Action) {
    let status: 'draft' | 'published' = 'draft';
    let published_at: string | null = saved?.published_at ?? null;
    switch (action) {
      case 'draft':
      case 'unpublish':
        status = 'draft';
        break;
      case 'publish':
        status = 'published';
        published_at = isLive && saved?.published_at ? saved.published_at : new Date().toISOString();
        break;
      case 'schedule':
        status = 'published';
        published_at = scheduledIso;
        break;
      case 'update':
        status = 'published';
        published_at = scheduledIso ?? saved?.published_at ?? new Date().toISOString();
        break;
    }
    return {
      title: form.title,
      slug: form.slug,
      excerpt: form.excerpt,
      content_html: form.content_html,
      featured_image_url: form.featured?.url ?? null,
      featured_image_alt: form.featured?.alt ?? null,
      author_id: form.author_id || null,
      status,
      published_at,
      category_ids: form.category_ids,
      tag_ids: form.tag_ids,
      seo_title: form.seo_title,
      seo_description: form.seo_description,
      canonical_url: form.canonical_url,
      robots_index: form.robots_index,
      robots_follow: form.robots_follow,
    };
  }

  async function save(action: Action, expectedOverride?: string) {
    if (busy) return;
    if (action === 'schedule' && !scheduleInFuture) {
      setErrors((e) => ({ ...e, published_at: 'Pick a date and time in the future to schedule.' }));
      return;
    }
    setBusy(action);
    setErrors({});
    setFormError(null);
    const submitted = form;
    try {
      const res = await fetch(saved ? `/api/admin/posts/${saved.id}` : '/api/admin/posts', {
        method: saved ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post: payloadFor(action), expected_updated_at: expectedOverride ?? saved?.updated_at ?? null }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        setConflict({ action });
        return;
      }
      if (!res.ok) {
        setErrors(data.fieldErrors ?? {});
        setFormError(data.error ?? 'The post could not be saved.');
        toast.show(data.error ?? 'The post could not be saved.', 'error');
        return;
      }
      const next = data.post as Saved;
      const nextForm: Form = { ...submitted, slug: next.slug, publishLocal: utcIsoToDubaiLocal(next.published_at) };
      setForm((current) => (current === submitted ? nextForm : { ...current, publishLocal: nextForm.publishLocal }));
      setBaseline(fingerprint(nextForm));
      setSaved(next);
      setNow(Date.now());
      clearBackup(next.id);
      const messages: Record<Action, string> = {
        draft: 'Draft saved.',
        publish: 'Published. The article is live.',
        schedule: `Scheduled for ${formatDateTime(next.published_at)}.`,
        update: 'Changes saved.',
        unpublish: 'Unpublished. The article is no longer public.',
      };
      if (!saved) {
        router.replace(`/admin/blog/${next.id}?created=1`);
        return;
      }
      toast.show(messages[action]);
    } catch {
      setFormError('Could not reach the server. Your changes are kept in this browser; try again.');
    } finally {
      setBusy(null);
    }
  }

  const primaryAction: Action = state === 'published' || state === 'scheduled' ? 'update' : 'draft';
  const saveShortcut = useRef<() => void>(() => {});
  useEffect(() => {
    saveShortcut.current = () => void save(primaryAction);
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveShortcut.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function resolveConflict(choice: 'reload' | 'overwrite' | 'keep') {
    const action = conflict?.action;
    setConflict(null);
    if (choice === 'reload') {
      clearBackup(saved?.id ?? null);
      setBaseline(fingerprint(form)); // allow leaving without the unsaved-changes prompt
      window.location.reload();
      return;
    }
    if (choice === 'overwrite' && saved && action) {
      const res = await fetch(`/api/admin/posts/${saved.id}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.show(data.error ?? 'Could not load the latest version.', 'error');
        return;
      }
      await save(action, data.post.updated_at as string);
    }
  }

  function restoreBackup() {
    if (!backup) return;
    setForm(backup.form);
    setBackup(null);
    toast.show('Unsaved changes restored. Save to keep them.');
  }

  const slugError = errors.slug ?? (slugCheck && !slugCheck.available && slugCheck.slug === form.slug.trim() ? slugCheck.message : null);
  const slugChangedOnLive = isLive && saved && form.slug.trim() !== saved.slug;

  return (
    <div className="adm-stack">
      {backup && (
        <Alert
          tone="info"
          action={
            <div className="adm-row">
              <Button size="sm" onClick={restoreBackup}>
                Restore
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  clearBackup(saved?.id ?? null);
                  setBackup(null);
                }}
              >
                Discard
              </Button>
            </div>
          }
        >
          Unsaved changes from {formatDateTime(backup.savedAt)} were found in this browser.
        </Alert>
      )}
      {formError && (
        <Alert tone="error">
          {formError}
          {Object.keys(errors).length > 1 && ' Check the highlighted fields.'}
        </Alert>
      )}

      <div className="adm-editor-layout">
        <div className="adm-stack">
          <Input
            id={ids.title}
            label="Title"
            required
            className="adm-title-input"
            value={form.title}
            maxLength={200}
            error={errors.title}
            onChange={(e) => {
              const title = e.target.value;
              setForm((f) => ({ ...f, title, slug: f.slugTouched ? f.slug : slugify(title) }));
            }}
          />
          <Input
            label="Slug"
            required
            value={form.slug}
            maxLength={120}
            error={slugError}
            hint={
              <>
                {siteUrl}/blog/<strong>{form.slug || 'your-slug'}</strong>
                {slugCheck?.available && slugCheck.slug === form.slug.trim() && <span className="adm-counter--ok"> · available</span>}
              </>
            }
            onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value.toLowerCase(), slugTouched: true }))}
            onBlur={() => setForm((f) => ({ ...f, slug: slugify(f.slug) }))}
          />
          {slugChangedOnLive && (
            <Alert tone="info">
              This article is live. Saving the new slug moves it to a new address; the old address <strong>/blog/{saved?.slug}</strong> will redirect
              (301) to the new one.
            </Alert>
          )}

          <div className="adm-field">
            <span className="adm-label" id={`${ids.body}-label`}>
              Body
            </span>
            <RichTextEditor
              id={ids.body}
              value={form.content_html}
              invalid={Boolean(errors.content_html)}
              describedBy={errors.content_html ? ids.bodyError : undefined}
              onChange={(html) => set('content_html', html)}
              onReady={(normalized) => {
                // TinyMCE normalises markup on load; treat that as the saved state, not an edit.
                setForm((f) => ({ ...f, content_html: normalized }));
                setBaseline((b) => {
                  const parsed = JSON.parse(b) as Omit<Form, 'slugTouched'>;
                  return JSON.stringify({ ...parsed, content_html: normalized });
                });
              }}
              onSaveShortcut={() => saveShortcut.current()}
            />
            {errors.content_html && (
              <p id={ids.bodyError} className="adm-error-text" role="alert">
                {errors.content_html}
              </p>
            )}
          </div>

          <Textarea
            id={ids.excerpt}
            label="Excerpt"
            rows={3}
            maxLength={1000}
            value={form.excerpt}
            error={errors.excerpt}
            hint={
              <span className={form.excerpt.length > 300 ? 'adm-counter--long' : undefined} data-testid="excerpt-counter">
                {form.excerpt.length} characters · shown on the blog list; aim for 120–300.
              </span>
            }
            onChange={(e) => set('excerpt', e.target.value)}
          />
        </div>

        <aside className="adm-editor-side" aria-label="Post settings">
          <Card title="Publish" titleAs="h2">
            <div className="adm-status-line">
              <Badge tone={POST_STATE_TONES[state]}>{saved ? POST_STATE_LABELS[state] : 'New'}</Badge>
              {state === 'scheduled' && <span className="adm-muted adm-small">{formatDateTime(saved?.published_at)}</span>}
              {dirty && <span className="adm-muted adm-small">Unsaved changes</span>}
            </div>
            <Input
              id={ids.date}
              label="Publish date and time"
              type="datetime-local"
              value={form.publishLocal}
              error={errors.published_at}
              hint={DUBAI_LABEL}
              onChange={(e) => set('publishLocal', e.target.value)}
            />
            <div className="adm-publish-actions">
              {(state === 'draft' || state === 'unpublished') && (
                <>
                  <Button variant="secondary" onClick={() => void save('draft')} loading={busy === 'draft'} disabled={busy !== null}>
                    Save draft
                  </Button>
                  {scheduleInFuture ? (
                    <Button onClick={() => void save('schedule')} loading={busy === 'schedule'} disabled={busy !== null}>
                      Schedule
                    </Button>
                  ) : (
                    <Button onClick={() => void save('publish')} loading={busy === 'publish'} disabled={busy !== null}>
                      Publish now
                    </Button>
                  )}
                </>
              )}
              {state === 'scheduled' && (
                <>
                  <Button onClick={() => void save('update')} loading={busy === 'update'} disabled={busy !== null}>
                    Update
                  </Button>
                  <Button variant="secondary" onClick={() => void save('publish')} loading={busy === 'publish'} disabled={busy !== null}>
                    Publish now
                  </Button>
                  <Button variant="ghost" onClick={() => void save('unpublish')} loading={busy === 'unpublish'} disabled={busy !== null}>
                    Unpublish
                  </Button>
                </>
              )}
              {state === 'published' && (
                <>
                  <Button onClick={() => void save('update')} loading={busy === 'update'} disabled={busy !== null}>
                    Update
                  </Button>
                  <Button variant="ghost" onClick={() => void save('unpublish')} loading={busy === 'unpublish'} disabled={busy !== null}>
                    Unpublish
                  </Button>
                </>
              )}
            </div>
            <div className="adm-row">
              {saved ? (
                <a className="adm-btn adm-btn--ghost adm-btn--sm" href={`/api/admin/preview?type=post&id=${saved.id}`} target="_blank" rel="noopener noreferrer">
                  Preview
                </a>
              ) : (
                <span className="adm-hint">Save once to preview.</span>
              )}
              {isLive && saved && (
                <a className="adm-btn adm-btn--ghost adm-btn--sm" href={`/blog/${saved.slug}`} target="_blank" rel="noopener noreferrer">
                  View live
                </a>
              )}
            </div>
            <p className="adm-hint" aria-live="polite">
              {saved ? `Last saved ${formatDateTime(saved.updated_at)}` : 'Not saved yet'}
              {dirty && saved ? ' · preview shows the last saved version' : ''}. Press Ctrl/Cmd+S to save.
            </p>
          </Card>

          <Card title="Featured image" titleAs="h2">
            <ImageField
              label="Image"
              value={form.featured}
              error={errors.featured_image_alt ?? errors.featured_image_url}
              onChange={(featured) => set('featured', featured)}
            />
          </Card>

          <Card title="Author and topics" titleAs="h2">
            <Select
              label="Author"
              value={form.author_id}
              error={errors.author_id}
              options={[{ value: '', label: 'No author' }, ...authors.map((a) => ({ value: a.id, label: a.name }))]}
              onChange={(e) => set('author_id', e.target.value)}
            />
            <TermPicker
              kind="categories"
              label="Categories"
              terms={categories}
              selected={form.category_ids}
              error={errors.category_ids}
              onChange={(v) => set('category_ids', v)}
              onCreated={(t) => setCategories((all) => [...all, t].sort((a, b) => a.name.localeCompare(b.name)))}
            />
            <TermPicker
              kind="tags"
              label="Tags"
              terms={tags}
              selected={form.tag_ids}
              error={errors.tag_ids}
              onChange={(v) => set('tag_ids', v)}
              onCreated={(t) => setTags((all) => [...all, t].sort((a, b) => a.name.localeCompare(b.name)))}
            />
          </Card>

          <Card title="SEO" titleAs="h2">
            <SeoPanel
              siteUrl={siteUrl}
              errors={errors}
              source={{
                title: form.title,
                slug: form.slug,
                excerpt: form.excerpt,
                body_text: bodyText,
                seo_title: form.seo_title,
                seo_description: form.seo_description,
                canonical_url: form.canonical_url,
                robots_index: form.robots_index,
                robots_follow: form.robots_follow,
              }}
              onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
            />
          </Card>
        </aside>
      </div>

      <ConflictDialog open={conflict !== null} onChoose={(c) => void resolveConflict(c)} />
    </div>
  );
}

function ConflictDialog({ open, onChoose }: { open: boolean; onChoose: (choice: 'reload' | 'overwrite' | 'keep') => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="adm-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onChoose('keep');
      }}
      data-testid="conflict-dialog"
    >
      <div className="adm-dialog-inner">
        <h2 id={titleId} style={{ fontSize: 22 }}>
          This post was updated by someone else — reload or overwrite
        </h2>
        <p className="adm-muted">
          Reload shows their version and discards your unsaved changes. Overwrite replaces their changes with yours.
        </p>
        <div className="adm-dialog-actions">
          <Button variant="ghost" onClick={() => onChoose('keep')}>
            Keep editing
          </Button>
          <Button variant="secondary" onClick={() => onChoose('reload')}>
            Reload
          </Button>
          <Button variant="danger" onClick={() => onChoose('overwrite')}>
            Overwrite
          </Button>
        </div>
      </div>
    </dialog>
  );
}
