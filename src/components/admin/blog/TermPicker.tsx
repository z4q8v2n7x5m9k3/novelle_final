'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { slugify } from '@/lib/validation/common';

export type Term = { id: string; name: string; slug: string };

/**
 * Multi-select with inline create (B-11): type a name and press Enter or comma. An existing term
 * with that name is selected; otherwise it is created through /api/admin/{categories|tags}.
 */
export function TermPicker({
  kind,
  label,
  terms,
  selected,
  onChange,
  onCreated,
  error,
}: {
  kind: 'categories' | 'tags';
  label: string;
  terms: Term[];
  selected: string[];
  onChange: (ids: string[]) => void;
  onCreated: (term: Term) => void;
  error?: string | null;
}) {
  const inputId = useId();
  const listId = useId();
  const hintId = useId();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const chosen = selected.map((id) => terms.find((t) => t.id === id)).filter((t): t is Term => Boolean(t));
  const query = text.trim().toLowerCase();
  const suggestions = terms.filter((t) => !selected.includes(t.id) && (!query || t.name.toLowerCase().includes(query))).slice(0, 8);

  async function add(raw: string) {
    const name = raw.replace(/,/g, ' ').trim();
    if (!name) return;
    setLocalError(null);
    const existing = terms.find((t) => t.name.toLowerCase() === name.toLowerCase() || t.slug === slugify(name));
    if (existing) {
      if (!selected.includes(existing.id)) onChange([...selected, existing.id]);
      setText('');
      return;
    }
    const slug = slugify(name);
    if (!slug) {
      setLocalError('Use letters or numbers in the name.');
      return;
    }
    setBusy(true);
    const res = await fetch(`/api/admin/${kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, slug }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setLocalError(data.fieldErrors?.name ?? data.fieldErrors?.slug ?? data.error ?? 'Could not add it.');
      return;
    }
    const term = data.item as Term;
    onCreated(term);
    onChange([...selected, term.id]);
    setText('');
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      void add(text);
    } else if (e.key === 'Backspace' && !text && selected.length) {
      onChange(selected.slice(0, -1));
    }
  }

  const shownError = localError ?? error ?? null;
  return (
    <div className="adm-field">
      <label className="adm-label" htmlFor={inputId}>
        {label}
      </label>
      {chosen.length > 0 && (
        <ul className="adm-chips" aria-label={`Selected ${label.toLowerCase()}`}>
          {chosen.map((t) => (
            <li key={t.id} className="adm-chip">
              <span>{t.name}</span>
              <button type="button" onClick={() => onChange(selected.filter((id) => id !== t.id))} aria-label={`Remove ${t.name}`}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={inputId}
        className="adm-input"
        value={text}
        list={listId}
        disabled={busy}
        placeholder={kind === 'tags' ? 'Add tags (Enter or comma)' : 'Add a category'}
        aria-describedby={hintId}
        aria-invalid={shownError ? true : undefined}
        onChange={(e) => {
          const v = e.target.value;
          // Picking a suggestion from the datalist fills the exact name: select it straight away.
          if (terms.some((t) => t.name === v && !selected.includes(t.id))) void add(v);
          else setText(v);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          if (text.trim()) void add(text);
        }}
      />
      <datalist id={listId}>
        {suggestions.map((t) => (
          <option key={t.id} value={t.name} />
        ))}
      </datalist>
      <p id={hintId} className="adm-hint">
        Pick from the list or type a new name and press Enter.
      </p>
      {shownError && <p className="adm-error-text">{shownError}</p>}
    </div>
  );
}
