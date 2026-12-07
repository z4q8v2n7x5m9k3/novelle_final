'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Badge, Button, Card, Input, Textarea, useToast } from '@/components/admin/ui';
import { showCreatedAddress } from '@/components/admin/EditorTitle';
import { saveErrorMessage, saveRequest } from '@/components/admin/saveRequest';
import { ImageField, type ImageValue } from '@/components/admin/media';
import { ConflictDialog } from '@/components/admin/ConflictDialog';
import { H1_HINT, RichTextEditor } from '@/components/admin/blog/RichTextEditor';
import { SeoPanel } from '@/components/admin/blog/SeoPanel';
import type { TrainerItem } from '@/components/admin/trainers/TrainerForm';
import { formatDateTime } from '@/lib/admin/format';
import { slugify } from '@/lib/validation/common';
import { BatchEditor, CurriculumEditor, FaqEditor, type BatchItem, type FaqItem, type ModuleItem } from './Repeaters';
import { TrainerPicker } from './TrainerPicker';

/**
 * Course editor (C-02..C-09, C-11, C-13). One form, sectioned, with a sticky in-page section nav.
 * Every save goes to /api/admin/courses, which validates, sanitises and stores the course and all
 * its children (curriculum, batches, FAQs, trainers) in one transaction. Saves carry the
 * updated_at the editor loaded, so a concurrent edit returns 409 instead of being overwritten;
 * the 16-course cap returns 409 COURSE_LIMIT and is shown as a plain message, never raw.
 */

export type EditorCourse = {
  id: string;
  title: string;
  slug: string;
  title_ar: string | null;
  tagline: string | null;
  overview_html: string;
  hero_image_url: string | null;
  hero_image_alt: string | null;
  duration: string | null;
  eligibility: string | null;
  certification: string | null;
  fees: string | null;
  category: string | null;
  pill_label: string | null;
  badge: string | null;
  availability: string | null;
  status: string;
  published_at: string | null;
  updated_at: string;
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  og_image_url: string | null;
  og_image_alt: string | null;
  robots_index: boolean;
  robots_follow: boolean;
  modules: { title: string; description_html: string }[];
  faqs: { question: string; answer_html: string }[];
  batches: { label: string; start_date: string; end_date: string | null; schedule_note: string | null }[];
  trainer_ids: string[];
};

type Saved = { id: string; slug: string; status: string; published_at: string | null; updated_at: string };

type Form = {
  title: string;
  slug: string;
  slugTouched: boolean;
  title_ar: string;
  tagline: string;
  category: string;
  pill_label: string;
  badge: string;
  availability: string;
  hero: ImageValue;
  duration: string;
  eligibility: string;
  certification: string;
  fees: string;
  overview_html: string;
  modules: ModuleItem[];
  batches: BatchItem[];
  faqs: FaqItem[];
  trainer_ids: string[];
  seo_title: string;
  seo_description: string;
  canonical_url: string;
  social: ImageValue;
  robots_index: boolean;
  robots_follow: boolean;
};

type Action = 'draft' | 'publish' | 'update' | 'unpublish';

/** Availability labels used on the site (the listing CTA follows them). Other text is kept as is. */
export const AVAILABILITY_OPTIONS = ['Open for Enquiry', 'Enquiry / Pending Confirmation', 'Coming Soon (Register Interest)'];

const SECTIONS = [
  { id: 'basics', label: 'Basics', fields: ['title', 'slug', 'title_ar', 'tagline', 'category', 'pill_label', 'badge', 'availability'] },
  { id: 'hero', label: 'Hero', fields: ['hero_image_url', 'hero_image_alt'] },
  { id: 'details', label: 'Key details', fields: ['duration', 'eligibility', 'certification', 'fees'] },
  { id: 'overview', label: 'Overview', fields: ['overview_html'] },
  { id: 'curriculum', label: 'Curriculum', fields: ['modules'] },
  { id: 'batches', label: 'Batches', fields: ['batches'] },
  { id: 'trainers', label: 'Trainers', fields: ['trainer_ids'] },
  { id: 'faqs', label: 'FAQs', fields: ['faqs'] },
  { id: 'seo', label: 'SEO', fields: ['seo_title', 'seo_description', 'canonical_url', 'og_image_url', 'og_image_alt'] },
] as const;

let seq = 0;
const newKey = (p: string) => `${p}-n${++seq}`;

function formFrom(c: EditorCourse | null): Form {
  return {
    title: c?.title ?? '',
    slug: c?.slug ?? '',
    slugTouched: Boolean(c),
    title_ar: c?.title_ar ?? '',
    tagline: c?.tagline ?? '',
    category: c?.category ?? '',
    pill_label: c?.pill_label ?? '',
    badge: c?.badge ?? '',
    availability: c?.availability ?? AVAILABILITY_OPTIONS[0],
    hero: c?.hero_image_url ? { url: c.hero_image_url, alt: c.hero_image_alt ?? '' } : null,
    duration: c?.duration ?? '',
    eligibility: c?.eligibility ?? '',
    certification: c?.certification ?? '',
    fees: c?.fees ?? '',
    overview_html: c?.overview_html ?? '',
    modules: (c?.modules ?? []).map((m, i) => ({ key: `m-${i}`, title: m.title, description_html: m.description_html, open: false })),
    batches: (c?.batches ?? []).map((b, i) => ({ key: `b-${i}`, label: b.label, start_date: b.start_date, end_date: b.end_date ?? '', schedule_note: b.schedule_note ?? '' })),
    faqs: (c?.faqs ?? []).map((f, i) => ({ key: `f-${i}`, question: f.question, answer_html: f.answer_html, open: false })),
    trainer_ids: c?.trainer_ids ?? [],
    seo_title: c?.seo_title ?? '',
    seo_description: c?.seo_description ?? '',
    canonical_url: c?.canonical_url ?? '',
    social: c?.og_image_url ? { url: c.og_image_url, alt: c.og_image_alt ?? '' } : null,
    robots_index: c?.robots_index ?? true,
    robots_follow: c?.robots_follow ?? true,
  };
}

/** What counts for "unsaved changes": not UI state (slugTouched, item keys, expanded/collapsed). */
function fingerprint(f: Form): string {
  const { slugTouched: _s, modules, batches, faqs, ...rest } = f;
  void _s;
  return JSON.stringify({
    ...rest,
    modules: modules.map(({ title, description_html }) => [title, description_html]),
    batches: batches.map(({ label, start_date, end_date, schedule_note }) => [label, start_date, end_date, schedule_note]),
    faqs: faqs.map(({ question, answer_html }) => [question, answer_html]),
  });
}

function textOf(html: string): string {
  if (typeof window === 'undefined' || !html) return '';
  return new DOMParser().parseFromString(html, 'text/html').body.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

type Backup = { form: Form; savedAt: string };
const backupKey = (id: string | null) => `novelle:course-backup:${id ?? 'new'}`;

export function CourseEditor({
  course,
  trainers: initialTrainers,
  categories: initialCategories,
  siteUrl,
  limitMessage,
}: {
  course: EditorCourse | null;
  trainers: TrainerItem[];
  categories: string[];
  siteUrl: string;
  limitMessage: string;
}) {
  const toast = useToast();
  const idBase = useId();
  const overviewErrorId = useId();

  const [form, setForm] = useState<Form>(() => formFrom(course));
  const [baseline, setBaseline] = useState<Form>(() => form);
  const [saved, setSaved] = useState<Saved | null>(
    course ? { id: course.id, slug: course.slug, status: course.status, published_at: course.published_at, updated_at: course.updated_at } : null,
  );
  const [trainers, setTrainers] = useState(initialTrainers);
  const [addingCategory, setAddingCategory] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  /** Set when a save timed out or never reached the server: offers "Try again" for that action. */
  const [retryAction, setRetryAction] = useState<Action | null>(null);
  const [limitHit, setLimitHit] = useState(false);
  const [busy, setBusy] = useState<Action | null>(null);
  const [conflict, setConflict] = useState<{ action: Action } | null>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [slugCheck, setSlugCheck] = useState<{ slug: string; available: boolean; message: string | null } | null>(null);
  const [activeSection, setActiveSection] = useState<string>('basics');

  const dirty = fingerprint(form) !== fingerprint(baseline);
  const isLive = saved?.status === 'published';
  const overviewText = useMemo(() => textOf(form.overview_html), [form.overview_html]);
  const categories = useMemo(() => {
    const all = new Set(initialCategories);
    if (course?.category) all.add(course.category);
    return [...all].sort((a, b) => a.localeCompare(b));
  }, [initialCategories, course?.category]);

  // Going Back to a page whose first save happened here restores "new" under the saved address: load that record.
  useEffect(() => {
    if (!course && !window.location.pathname.endsWith('/new')) window.location.reload();
  }, [course]);

  const set = useCallback(<K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value })), []);

  // ---- localStorage backup + restore prompt ------------------------------------------------
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(backupKey(course?.id ?? null));
      if (!raw) return;
      const b = JSON.parse(raw) as Backup;
      if (fingerprint(b.form) !== fingerprint(formFrom(course))) setBackup(b);
      else window.localStorage.removeItem(backupKey(course?.id ?? null));
    } catch {
      /* unreadable backup: ignore */
    }
  }, [course]);

  useEffect(() => {
    if (!dirty || backup) return;
    const t = window.setTimeout(() => {
      try {
        window.localStorage.setItem(backupKey(saved?.id ?? null), JSON.stringify({ form, savedAt: new Date().toISOString() } satisfies Backup));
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
        const res = await fetch(`/api/admin/courses/slug-check?slug=${encodeURIComponent(slug)}&id=${saved?.id ?? ''}`, { signal: ctrl.signal });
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

  // ---- section nav: highlight the section in view ------------------------------------------
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(`${idBase}-${s.id}`)).filter((e): e is HTMLElement => Boolean(e));
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveSection(visible[0].target.getAttribute('data-section') ?? 'basics');
      },
      { rootMargin: '-120px 0px -55% 0px' },
    );
    els.forEach((e) => obs.observe(e));
    return () => obs.disconnect();
  }, [idBase]);

  // ---- rich text normalisation (TinyMCE rewrites markup on load: not an edit) ---------------
  const normalizeOverview = useCallback((html: string) => {
    setForm((f) => ({ ...f, overview_html: html }));
    setBaseline((b) => ({ ...b, overview_html: html }));
  }, []);

  const normalizeItem = useCallback((list: 'modules' | 'faqs', field: 'description_html' | 'answer_html', key: string, html: string, original: string) => {
    const patch = <T extends { key: string }>(items: T[]): T[] =>
      items.map((i) => (i.key === key && (i as unknown as Record<string, string>)[field] === original ? { ...i, [field]: html } : i));
    const apply = (f: Form): Form => (list === 'modules' ? { ...f, modules: patch(f.modules) } : { ...f, faqs: patch(f.faqs) });
    setForm(apply);
    setBaseline(apply);
  }, []);

  // ---- repeaters: add / remove with undo ---------------------------------------------------
  function removeWithUndo<K extends 'modules' | 'batches' | 'faqs'>(list: K, index: number, noun: string) {
    const item = form[list][index];
    if (!item) return;
    setForm((f) => ({ ...f, [list]: (f[list] as Form[K]).filter((_, i) => i !== index) }));
    toast.show(`${noun} removed.`, 'info', {
      label: 'Undo',
      onClick: () =>
        setForm((f) => {
          const next = [...(f[list] as Form[K])] as Form[K];
          (next as unknown[]).splice(Math.min(index, next.length), 0, item);
          return { ...f, [list]: next };
        }),
    });
  }

  // ---- save -------------------------------------------------------------------------------
  function payloadFor(action: Action) {
    const status = action === 'publish' || action === 'update' ? 'published' : 'draft';
    return {
      title: form.title,
      slug: form.slug,
      title_ar: form.title_ar,
      tagline: form.tagline,
      category: form.category,
      pill_label: form.pill_label,
      badge: form.badge,
      availability: form.availability,
      hero_image_url: form.hero?.url ?? null,
      hero_image_alt: form.hero?.alt ?? null,
      duration: form.duration,
      eligibility: form.eligibility,
      certification: form.certification,
      fees: form.fees,
      overview_html: form.overview_html,
      status,
      published_at: saved?.published_at ?? null, // the server stamps the first publish
      modules: form.modules.map(({ title, description_html }) => ({ title, description_html })),
      batches: form.batches.map(({ label, start_date, end_date, schedule_note }) => ({ label, start_date, end_date, schedule_note })),
      faqs: form.faqs.map(({ question, answer_html }) => ({ question, answer_html })),
      trainer_ids: form.trainer_ids,
      seo_title: form.seo_title,
      seo_description: form.seo_description,
      canonical_url: form.canonical_url,
      og_image_url: form.social?.url ?? null,
      og_image_alt: form.social?.alt ?? null,
      robots_index: form.robots_index,
      robots_follow: form.robots_follow,
    };
  }

  function openItemsWithErrors(fieldErrors: Record<string, string>) {
    const open = (list: 'modules' | 'faqs') => (items: (ModuleItem | FaqItem)[]) =>
      items.map((it, i) => (Object.keys(fieldErrors).some((k) => k.startsWith(`${list}.${i}.`)) ? { ...it, open: true } : it));
    setForm((f) => ({ ...f, modules: open('modules')(f.modules) as ModuleItem[], faqs: open('faqs')(f.faqs) as FaqItem[] }));
    const firstSection = SECTIONS.find((s) => Object.keys(fieldErrors).some((k) => (s.fields as readonly string[]).includes(k.split('.')[0])));
    if (firstSection) document.getElementById(`${idBase}-${firstSection.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function save(action: Action, expectedOverride?: string) {
    if (busy) return;
    setBusy(action);
    setErrors({});
    setFormError(null);
    setRetryAction(null);
    setLimitHit(false);
    const submitted = form;
    try {
      const { res, data } = await saveRequest(saved ? `/api/admin/courses/${saved.id}` : '/api/admin/courses', saved ? 'PUT' : 'POST', {
        course: payloadFor(action),
        expected_updated_at: expectedOverride ?? saved?.updated_at ?? null,
      });
      if (res.status === 409 && data.code === 'COURSE_LIMIT') {
        setLimitHit(true);
        toast.show(limitMessage, 'error');
        return;
      }
      if (res.status === 409) {
        setConflict({ action });
        return;
      }
      if (!res.ok) {
        const fe = (data.fieldErrors ?? {}) as Record<string, string>;
        setErrors(fe);
        setFormError(data.error ?? 'The course could not be saved.');
        toast.show(data.error ?? 'The course could not be saved.', 'error');
        openItemsWithErrors(fe);
        return;
      }
      const next = data.course as Saved;
      const nextForm: Form = { ...submitted, slug: next.slug, slugTouched: true };
      // Anything edited while the save was running is newer than what was saved: keep it, as unsaved.
      setForm((current) => ({ ...current, slugTouched: true, slug: current.slug === submitted.slug ? nextForm.slug : current.slug }));
      setBaseline(nextForm);
      setSaved(next);
      clearBackup(next.id);
      if (!saved) {
        // Only the address changes: navigating would remount the editor and drop text typed meanwhile.
        showCreatedAddress(`/admin/courses/${next.id}`);
      }
      const messages: Record<Action, string> = {
        draft: 'Draft saved.',
        publish: 'Published. The course is live.',
        update: 'Changes saved. The live page updates within a minute.',
        unpublish: 'Unpublished. The course is no longer on the website.',
      };
      toast.show(saved || action !== 'draft' ? messages[action] : 'Course created as a draft.');
    } catch (err) {
      setFormError(saveErrorMessage(err));
      setRetryAction(action);
    } finally {
      setBusy(null);
    }
  }

  const primaryAction: Action = isLive ? 'update' : 'draft';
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
      setBaseline(form); // allow leaving without the unsaved-changes prompt
      window.location.reload();
      return;
    }
    if (choice === 'overwrite' && saved && action) {
      const res = await fetch(`/api/admin/courses/${saved.id}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.show(data.error ?? 'Could not load the latest version.', 'error');
        return;
      }
      await save(action, data.course.updated_at as string);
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
  const sectionHasError = (fields: readonly string[]) => Object.keys(errors).some((k) => fields.includes(k.split('.')[0]));
  const availabilityOptions = AVAILABILITY_OPTIONS.includes(form.availability) || !form.availability ? AVAILABILITY_OPTIONS : [...AVAILABILITY_OPTIONS, form.availability];

  const section = (id: (typeof SECTIONS)[number]['id'], title: string, children: ReactNode, description?: ReactNode) => (
    <section id={`${idBase}-${id}`} data-section={id} className="adm-card adm-editor-section" aria-labelledby={`${idBase}-${id}-h`}>
      <h2 className="adm-card-title" id={`${idBase}-${id}-h`}>
        {title}
      </h2>
      {description && <p className="adm-hint">{description}</p>}
      <div className="adm-stack">{children}</div>
    </section>
  );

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
      {limitHit && (
        <Alert tone="error">
          <span data-testid="course-limit-message">{limitMessage}</span>{' '}
          <Link href="/admin/courses" className="adm-link">
            Go to the course list
          </Link>
        </Alert>
      )}
      {formError && (
        <Alert
          tone="error"
          action={
            retryAction && (
              <Button variant="secondary" size="sm" onClick={() => void save(retryAction)} data-testid="save-retry">
                Try again
              </Button>
            )
          }
        >
          {formError}
          {Object.keys(errors).length > 1 && ' Check the highlighted fields.'}
        </Alert>
      )}

      <div className="adm-editor-layout">
        <div className="adm-stack">
          <nav className="adm-section-nav" aria-label="Course sections">
            {SECTIONS.map((s) => (
              <a
                key={s.id}
                href={`#${idBase}-${s.id}`}
                aria-current={activeSection === s.id ? 'true' : undefined}
                className={sectionHasError(s.fields) ? 'adm-section-nav--error' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(`${idBase}-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  setActiveSection(s.id);
                }}
              >
                {s.label}
                {sectionHasError(s.fields) && <span className="adm-sr-only"> (has errors)</span>}
              </a>
            ))}
          </nav>

          {section(
            'basics',
            'Basics',
            <>
              <Input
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
                    {siteUrl}/courses/<strong>{form.slug || 'your-slug'}</strong>
                    {slugCheck?.available && slugCheck.slug === form.slug.trim() && <span className="adm-counter--ok"> · available</span>}
                  </>
                }
                onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value.toLowerCase(), slugTouched: true }))}
                onBlur={() => setForm((f) => ({ ...f, slug: slugify(f.slug) }))}
              />
              {slugChangedOnLive && (
                <Alert tone="info">
                  This course is live. Saving the new slug moves it to a new address; the old address <strong>/courses/{saved?.slug}</strong> will redirect
                  to the new one with a permanent (308) redirect, so existing links keep working.
                </Alert>
              )}
              <div className="adm-form-grid">
                <Input label="Arabic title" dir="rtl" lang="ar" value={form.title_ar} maxLength={200} error={errors.title_ar} onChange={(e) => set('title_ar', e.target.value)} />
                <div className="adm-field">
                  <label className="adm-label" htmlFor={`${idBase}-category`}>
                    Category
                  </label>
                  {addingCategory ? (
                    <div className="adm-row" style={{ flexWrap: 'nowrap' }}>
                      <input
                        id={`${idBase}-category`}
                        className="adm-input"
                        value={form.category}
                        maxLength={80}
                        placeholder="New category name"
                        autoFocus
                        onChange={(e) => set('category', e.target.value)}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setAddingCategory(false);
                          set('category', course?.category ?? '');
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <select
                      id={`${idBase}-category`}
                      className="adm-select"
                      value={form.category}
                      onChange={(e) => {
                        if (e.target.value === '__new') {
                          setAddingCategory(true);
                          set('category', '');
                        } else set('category', e.target.value);
                      }}
                    >
                      <option value="">No category</option>
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value="__new">+ Add a new category…</option>
                    </select>
                  )}
                  <p className="adm-hint">Groups courses into tabs on the courses page.</p>
                  {errors.category && <p className="adm-error-text">{errors.category}</p>}
                </div>
              </div>
              <Textarea label="Tagline" rows={2} maxLength={500} value={form.tagline} error={errors.tagline} hint="One or two sentences under the title. Also the default search description." onChange={(e) => set('tagline', e.target.value)} />
              <div className="adm-form-grid">
                <Input label="Pill label" value={form.pill_label} maxLength={80} error={errors.pill_label} hint="Short label on the course card, e.g. Facial." onChange={(e) => set('pill_label', e.target.value)} />
                <Input label="Badge" value={form.badge} maxLength={80} error={errors.badge} hint="Corner badge, e.g. Core Program." onChange={(e) => set('badge', e.target.value)} />
                <div className="adm-field">
                  <label className="adm-label" htmlFor={`${idBase}-availability`}>
                    Availability
                  </label>
                  <select id={`${idBase}-availability`} className="adm-select" value={form.availability} onChange={(e) => set('availability', e.target.value)}>
                    {availabilityOptions.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                  <p className="adm-hint">Sets the button on the course card.</p>
                </div>
              </div>
            </>,
          )}

          {section(
            'hero',
            'Hero',
            <ImageField label="Banner image" value={form.hero} error={errors.hero_image_alt ?? errors.hero_image_url} onChange={(hero) => set('hero', hero)} />,
            'The large image at the top of the course page, also used on the course card and when the page is shared.',
          )}

          {section(
            'details',
            'Key details',
            <div className="adm-form-grid">
              <Input label="Duration" value={form.duration} maxLength={120} error={errors.duration} placeholder="e.g. 6 weeks" onChange={(e) => set('duration', e.target.value)} />
              <Input label="Certification" value={form.certification} maxLength={300} error={errors.certification} placeholder="e.g. CIBTAC Level 3" onChange={(e) => set('certification', e.target.value)} />
              <Input
                label="Fees"
                value={form.fees}
                maxLength={200}
                error={errors.fees}
                placeholder="e.g. AED 3,500"
                hint='Free text. A single amount in AED (e.g. "AED 3,500") is also given to search engines as the price.'
                onChange={(e) => set('fees', e.target.value)}
              />
              <Textarea label="Eligibility" rows={2} maxLength={1000} value={form.eligibility} error={errors.eligibility} placeholder="Who can join" onChange={(e) => set('eligibility', e.target.value)} />
            </div>,
            'Shown as a strip under the hero. Empty items are hidden.',
          )}

          {section(
            'overview',
            'Overview',
            <div className="adm-field">
              <span className="adm-sr-only" id={`${idBase}-overview-label`}>
                Overview
              </span>
              <p className="adm-hint">{H1_HINT}</p>
              <RichTextEditor
                id={`${idBase}-overview-editor`}
                label="Overview"
                value={form.overview_html}
                invalid={Boolean(errors.overview_html)}
                describedBy={errors.overview_html ? overviewErrorId : undefined}
                onChange={(html) => set('overview_html', html)}
                onReady={normalizeOverview}
                onSaveShortcut={() => saveShortcut.current()}
              />
              {errors.overview_html && (
                <p id={overviewErrorId} className="adm-error-text" role="alert">
                  {errors.overview_html}
                </p>
              )}
            </div>,
          )}

          {section(
            'curriculum',
            'Curriculum',
            <CurriculumEditor
              idBase={idBase}
              items={form.modules}
              errors={errors}
              onChange={(modules) => set('modules', modules)}
              onAdd={() => set('modules', [...form.modules, { key: newKey('m'), title: '', description_html: '', open: true }])}
              onRemove={(i) => removeWithUndo('modules', i, 'Module')}
              onNormalized={(key, html, original) => normalizeItem('modules', 'description_html', key, html, original)}
            />,
            'Numbered modules, shown as an accordion. Drag to reorder.',
          )}

          {section(
            'batches',
            'Batches',
            <BatchEditor
              items={form.batches}
              errors={errors}
              onChange={(batches) => set('batches', batches)}
              onAdd={() => set('batches', [...form.batches, { key: newKey('b'), label: '', start_date: '', end_date: '', schedule_note: '' }])}
              onRemove={(i) => removeWithUndo('batches', i, 'Batch')}
            />,
          )}

          {section(
            'trainers',
            'Trainers',
            <TrainerPicker
              trainers={trainers}
              selected={form.trainer_ids}
              error={errors.trainer_ids}
              onChange={(ids) => set('trainer_ids', ids)}
              onCreated={(t) => {
                setTrainers((all) => [...all, t].sort((a, b) => a.name.localeCompare(b.name)));
                toast.show(`Added ${t.name}.`);
              }}
            />,
            <>
              Shown in this order on the course page. Manage all trainers on <Link href="/admin/trainers">Authors &amp; Trainers</Link>.
            </>,
          )}

          {section(
            'faqs',
            'FAQs',
            <FaqEditor
              idBase={idBase}
              items={form.faqs}
              errors={errors}
              onChange={(faqs) => set('faqs', faqs)}
              onAdd={() => set('faqs', [...form.faqs, { key: newKey('f'), question: '', answer_html: '', open: true }])}
              onRemove={(i) => removeWithUndo('faqs', i, 'Question')}
              onNormalized={(key, html, original) => normalizeItem('faqs', 'answer_html', key, html, original)}
            />,
          )}

          {section(
            'seo',
            'SEO',
            <SeoPanel
              siteUrl={siteUrl}
              pathPrefix="/courses/"
              subject="course"
              errors={errors}
              source={{
                title: form.title,
                slug: form.slug,
                excerpt: form.tagline,
                body_text: overviewText,
                seo_title: form.seo_title,
                seo_description: form.seo_description,
                canonical_url: form.canonical_url,
                social: form.social,
                robots_index: form.robots_index,
                robots_follow: form.robots_follow,
              }}
              onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
            />,
          )}
        </div>

        <aside className="adm-editor-side" aria-label="Publish">
          <Card title="Publish" titleAs="h2">
            <div className="adm-status-line">
              <Badge tone={isLive ? 'success' : 'neutral'}>{saved ? (isLive ? 'Published' : 'Draft') : 'New'}</Badge>
              {dirty && <span className="adm-muted adm-small">Unsaved changes</span>}
            </div>
            <div className="adm-publish-actions">
              {isLive ? (
                <>
                  <Button onClick={() => void save('update')} loading={busy === 'update'} disabled={busy !== null}>
                    Update
                  </Button>
                  <Button variant="ghost" onClick={() => void save('unpublish')} loading={busy === 'unpublish'} disabled={busy !== null}>
                    Unpublish
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => void save('draft')} loading={busy === 'draft'} disabled={busy !== null}>
                    Save draft
                  </Button>
                  <Button onClick={() => void save('publish')} loading={busy === 'publish'} disabled={busy !== null}>
                    Publish
                  </Button>
                </>
              )}
            </div>
            <div className="adm-row">
              {saved ? (
                <a className="adm-btn adm-btn--ghost adm-btn--sm" href={`/api/admin/preview?type=course&id=${saved.id}`} target="_blank" rel="noopener noreferrer">
                  Preview
                </a>
              ) : (
                <span className="adm-hint">Save once to preview.</span>
              )}
              {isLive && saved && (
                <a className="adm-btn adm-btn--ghost adm-btn--sm" href={`/courses/${saved.slug}`} target="_blank" rel="noopener noreferrer">
                  View live
                </a>
              )}
            </div>
            <p className="adm-hint" aria-live="polite">
              {saved ? `Last saved ${formatDateTime(saved.updated_at)}` : 'Not saved yet'}
              {dirty && saved ? ' · preview shows the last saved version' : ''}. Press Ctrl/Cmd+S to save.
            </p>
          </Card>
        </aside>
      </div>

      <ConflictDialog open={conflict !== null} subject="course" onChoose={(c) => void resolveConflict(c)} />
    </div>
  );
}
