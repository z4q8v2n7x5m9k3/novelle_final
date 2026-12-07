'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { EnquirySource } from './schema';

/**
 * Shared behaviour for every enquiry form (D-02): the homepage "Book your visit" form and the
 * contact page form (with ?course pre-selection). Keeps each form's existing design; adds:
 *  - inline field errors (checked in the browser with the server's own schema, then by the server),
 *  - a sending state and double-submit prevention,
 *  - focus moved to the first invalid field, the success message or the error message,
 *  - success only when the server confirms the email was sent; any other outcome is an error
 *    with WhatsApp and phone fallbacks (rendered by the form),
 *  - the honeypot and fill-time trap values.
 */

export type EnquiryStatus = 'idle' | 'sending' | 'sent' | 'error';
export type FormError = { code: string; message: string };

const FALLBACK_MESSAGE = 'Sorry, we could not send your enquiry right now. Please contact us on WhatsApp or by phone and we will help straight away.';

export function useEnquiryForm(source: EnquirySource) {
  const [status, setStatus] = useState<EnquiryStatus>('idle');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<FormError | null>(null);
  const [website, setWebsite] = useState('');
  const startedAt = useRef<number>(0);
  const inFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  useEffect(() => {
    if (status === 'sent') successRef.current?.focus();
    if (status === 'error') errorRef.current?.focus();
  }, [status]);

  const focusField = (name: string) => {
    const el = formRef.current?.querySelector<HTMLElement>(`[name="${name}"]`);
    el?.focus();
  };

  const showFieldErrors = (errors: Record<string, string>) => {
    setFieldErrors(errors);
    const first = Object.keys(errors)[0];
    if (first) requestAnimationFrame(() => focusField(first));
  };

  /** Clears a field's error as soon as the visitor edits it. */
  const clearFieldError = useCallback((name: string) => {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }, []);

  const submit = async (values: Record<string, unknown>) => {
    if (inFlight.current) return; // double-submit prevention (also covers double clicks before re-render)
    inFlight.current = true;
    setFormError(null);
    const payload = { ...values, source, website, startedAt: startedAt.current };

    try {
      // The schema (and zod) load on the first submit, not with the page (P6, D-03).
      const { enquirySchema } = await import('./schema');
      const check = enquirySchema.safeParse(payload);
      if (!check.success) {
        const errors: Record<string, string> = {};
        for (const issue of check.error.issues) {
          const key = issue.path.map(String).join('.') || '_form';
          errors[key] ??= issue.message;
        }
        showFieldErrors(errors);
        return;
      }

      setStatus('sending');
      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; code?: string; fieldErrors?: Record<string, string> };
      if (res.ok && data.ok === true) {
        setFieldErrors({});
        setStatus('sent');
        return;
      }
      if (res.status === 400 && data.fieldErrors && Object.keys(data.fieldErrors).length) {
        setStatus('idle');
        showFieldErrors(data.fieldErrors);
        return;
      }
      setFormError({
        code: data.code ?? `HTTP_${res.status}`,
        message: res.status === 429 && data.error ? data.error : FALLBACK_MESSAGE,
      });
      setStatus('error');
    } catch {
      setFormError({ code: 'NETWORK', message: FALLBACK_MESSAGE });
      setStatus('error');
    } finally {
      inFlight.current = false;
    }
  };

  return {
    status,
    sending: status === 'sending',
    fieldErrors,
    formError,
    clearFieldError,
    submit,
    formRef,
    successRef,
    errorRef,
    honeypot: { value: website, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setWebsite(e.target.value) },
  };
}

/** aria wiring for one field: invalid flag and the id of its error message. */
export function fieldA11y(name: string, errors: Record<string, string>, formId: string) {
  const id = `${formId}-${name}-error`;
  return errors[name] ? { 'aria-invalid': true as const, 'aria-describedby': id } : { 'aria-invalid': false as const };
}
