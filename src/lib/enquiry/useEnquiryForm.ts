'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { EnquirySource } from './schema';
import { useSiteSettings } from '@/components/settings/SiteSettingsProvider';
import { whatsappUrl } from '@/lib/settings/format';

/**
 * Shared behaviour for every enquiry form: the homepage "Book your visit" form and the contact
 * page form (with ?course pre-selection). Since DECISIONS #118 the forms hand over to WhatsApp:
 * the details are checked in the browser with the enquiry schema (inline field errors, focus on
 * the first invalid field), then WhatsApp opens with a ready-to-send message to the academy's
 * number from site settings. Nothing is emailed or stored.
 */

export type EnquiryStatus = 'idle' | 'sending' | 'sent' | 'error';
export type FormError = { code: string; message: string };

const OPENING: Record<EnquirySource, string> = {
  contact: 'Hello Al Novelle, I would like to enquire about your courses.',
  visit: 'Hello Al Novelle, I would like to book a visit to the academy.',
};

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** The WhatsApp message for a completed form: an opening line, then one line per filled field. */
export function enquiryWhatsappText(source: EnquirySource, values: Record<string, unknown>, courseTitle?: string): string {
  const rows: [string, string][] = [
    ['Name', text(values.name)],
    ['Phone', text(values.phone)],
    ['Email', text(values.email)],
    ['Course', courseTitle?.trim() || text(values.course)],
    ['Preferred date', text(values.preferredDate)],
    ['Message', text(values.message)],
  ];
  return [OPENING[source], '', ...rows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`)].join('\n');
}

export function useEnquiryForm(source: EnquirySource) {
  const { whatsapp } = useSiteSettings();
  const [whatsappLink, setWhatsappLink] = useState('');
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

  const submit = async (values: Record<string, unknown>, options: { courseTitle?: string } = {}) => {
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

      const url = whatsappUrl(whatsapp, enquiryWhatsappText(source, values, options.courseTitle));
      setFieldErrors({});
      setWhatsappLink(url);
      // A new tab where the browser allows it; otherwise this tab goes to WhatsApp.
      const opened = window.open(url, '_blank');
      if (opened) opened.opener = null;
      else window.location.assign(url);
      setStatus('sent');
    } finally {
      inFlight.current = false;
    }
  };

  return {
    status,
    sending: status === 'sending',
    /** The WhatsApp link built from the completed form (for the "open WhatsApp again" button). */
    whatsappLink,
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
