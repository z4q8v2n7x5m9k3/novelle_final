'use client';

import { useState, type FormEvent } from 'react';
import { Alert, Button, Input, Textarea } from '@/components/admin/ui';
import { saveErrorMessage, saveRequest, type SaveResult } from '@/components/admin/saveRequest';
import { ImageField, type ImageValue } from '@/components/admin/media';
import { slugify } from '@/lib/validation/common';

/** Trainer fields (C-05). Used on /admin/trainers and inline from the course editor. */

export type TrainerItem = {
  id: string;
  name: string;
  slug: string;
  credentials: string | null;
  bio: string | null;
  photo_url: string | null;
  photo_alt: string | null;
  courses: { id: string; title: string; slug: string; status: string }[];
};

type Draft = { name: string; slug: string; slugTouched: boolean; credentials: string; bio: string; photo: ImageValue };

export const draftFrom = (t: TrainerItem | null): Draft =>
  t
    ? { name: t.name, slug: t.slug, slugTouched: true, credentials: t.credentials ?? '', bio: t.bio ?? '', photo: t.photo_url ? { url: t.photo_url, alt: t.photo_alt ?? '' } : null }
    : { name: '', slug: '', slugTouched: false, credentials: '', bio: '', photo: null };

export function TrainerForm({
  editing,
  onSaved,
  onCancel,
  compact = false,
}: {
  editing: TrainerItem | null;
  onSaved: (item: TrainerItem, created: boolean) => void;
  onCancel?: () => void;
  compact?: boolean;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(editing));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    setSaving(true);
    setErrors({});
    setFormError(null);
    let result: SaveResult;
    try {
      result = await saveRequest(editing ? `/api/admin/trainers/${editing.id}` : '/api/admin/trainers', editing ? 'PATCH' : 'POST', {
        name: draft.name,
        slug: draft.slug,
        credentials: draft.credentials,
        bio: draft.bio,
        photo_url: draft.photo?.url ?? null,
        photo_alt: draft.photo?.alt ?? null,
      });
    } catch (err) {
      setFormError(saveErrorMessage(err)); // the form keeps its values; its Save button is the retry
      return;
    } finally {
      setSaving(false);
    }
    const { res, data } = result;
    if (!res.ok) {
      setErrors(data.fieldErrors ?? {});
      if (!data.fieldErrors) setFormError(data.error ?? 'The trainer could not be saved.');
      return;
    }
    onSaved(data.item as TrainerItem, !editing);
    if (!editing) setDraft(draftFrom(null));
  }

  const err = (k: string) => errors[k] ?? null;
  // Inside the course editor this sits in the editor's <form>, so it cannot be a nested form.
  const Wrapper = compact ? 'div' : 'form';

  return (
    <Wrapper className="adm-stack" {...(compact ? {} : { onSubmit: submit, noValidate: true })}>
      {formError && <Alert tone="error">{formError}</Alert>}
      <div className="adm-form-grid">
        <Input
          label="Name"
          required
          value={draft.name}
          maxLength={120}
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
          hint="Lowercase letters, numbers and hyphens."
          error={err('slug')}
          onChange={(e) => setDraft((d) => ({ ...d, slug: e.target.value, slugTouched: true }))}
          onBlur={() => setDraft((d) => ({ ...d, slug: slugify(d.slug) }))}
        />
      </div>
      <Input
        label="Title / credentials"
        value={draft.credentials}
        maxLength={200}
        hint="For example: CIBTAC-certified educator, 12 years in aesthetics."
        error={err('credentials')}
        onChange={(e) => setDraft((d) => ({ ...d, credentials: e.target.value }))}
      />
      <Textarea label="Bio" rows={compact ? 3 : 4} maxLength={4000} value={draft.bio} error={err('bio')} onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))} />
      <ImageField label="Photo" value={draft.photo} error={err('photo_alt') ?? err('photo_url')} onChange={(photo) => setDraft((d) => ({ ...d, photo }))} />
      <div className="adm-row">
        <Button type={compact ? 'button' : 'submit'} loading={saving} onClick={compact ? () => void submit() : undefined}>
          {editing ? 'Save changes' : 'Add trainer'}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </Wrapper>
  );
}
