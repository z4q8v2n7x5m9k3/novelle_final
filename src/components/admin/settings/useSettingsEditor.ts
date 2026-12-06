'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/components/admin/ui';
import type { SettingsKey, SettingsValues } from '@/lib/validation/settings';

/**
 * Editor state for a set of site_settings keys (P5): values, the updated_at each was loaded at,
 * field errors keyed `<key>.<path>`, dirty tracking, save (changed keys only) and the 409
 * reload/overwrite flow shared with the post and course editors.
 */

export type Entry<K extends SettingsKey> = { key: K; value: SettingsValues[K]; updatedAt: string };
export type Snapshot<K extends SettingsKey> = { [P in K]: Entry<P> };
type Values<K extends SettingsKey> = { [P in K]: SettingsValues[P] };

function valuesOf<K extends SettingsKey>(snap: Snapshot<K>): Values<K> {
  const out = {} as Values<K>;
  for (const key of Object.keys(snap) as K[]) out[key] = snap[key].value;
  return out;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function useSettingsEditor<K extends SettingsKey>(endpoint: string, initial: Snapshot<K>) {
  const toast = useToast();
  const [values, setValues] = useState<Values<K>>(() => valuesOf(initial));
  const [baseline, setBaseline] = useState<Values<K>>(() => valuesOf(initial));
  const [stamps, setStamps] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.values<Entry<K>>(initial as Record<string, Entry<K>>).map((e) => [e.key, e.updatedAt])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);

  const changedKeys = useMemo(() => (Object.keys(values) as K[]).filter((k) => !same(values[k], baseline[k])), [values, baseline]);
  const dirty = changedKeys.length > 0;

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const set = useCallback(<P extends K>(key: P, value: SettingsValues[P]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((prev) => {
      const next = Object.fromEntries(Object.entries(prev).filter(([k]) => k !== key && !k.startsWith(`${key}.`)));
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });
  }, []);

  /** Error for `<key>` or `<key>.<path>`. */
  const errorFor = useCallback((path: string) => errors[path] ?? null, [errors]);

  async function save(overrideStamps?: Record<string, string>) {
    if (!dirty || saving) return;
    setSaving(true);
    setFormError(null);
    const useStamps = overrideStamps ?? stamps;
    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: changedKeys.map((key) => ({ key, value: values[key], expectedUpdatedAt: useStamps[key] })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.code === 'STALE') {
        setConflict(true);
        return;
      }
      if (!res.ok) {
        if (data.fieldErrors) setErrors(data.fieldErrors as Record<string, string>);
        setFormError(data.error ?? 'Could not save. Please try again.');
        toast.show(data.error ?? 'Could not save.', 'error');
        return;
      }
      const saved = data.items as Record<string, Entry<K>>;
      setStamps((s) => ({ ...s, ...Object.fromEntries(Object.values(saved).map((e) => [e.key, e.updatedAt])) }));
      const savedValues = Object.fromEntries(Object.values(saved).map((e) => [e.key, e.value]));
      setValues((v) => ({ ...v, ...savedValues }));
      setBaseline((b) => ({ ...b, ...values, ...savedValues }));
      setErrors({});
      toast.show('Saved. The website shows the change on the next page load.');
    } catch {
      setFormError('Could not reach the server. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  async function resolveConflict(choice: 'reload' | 'overwrite' | 'keep') {
    setConflict(false);
    if (choice === 'keep') return;
    const res = await fetch(endpoint, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.show(data.error ?? 'Could not load the latest settings.', 'error');
      return;
    }
    const latest = data.items as Snapshot<K>;
    const latestStamps = Object.fromEntries(Object.values<Entry<K>>(latest as Record<string, Entry<K>>).map((e) => [e.key, e.updatedAt]));
    if (choice === 'reload') {
      const v = valuesOf(latest);
      setValues(v);
      setBaseline(v);
      setStamps(latestStamps);
      setErrors({});
      toast.show('Loaded the latest settings.', 'info');
      return;
    }
    setStamps(latestStamps);
    await save(latestStamps);
  }

  return { values, set, errors, errorFor, formError, saving, dirty, changedKeys, save: () => save(), conflict, resolveConflict };
}
