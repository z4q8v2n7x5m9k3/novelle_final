'use client';

import { forwardRef } from 'react';
import { useSiteSettings } from '@/components/settings/SiteSettingsProvider';
import { telHref, whatsappUrl } from '@/lib/settings/format';
import type { FormError } from '@/lib/enquiry/useEnquiryForm';

/** Shared pieces of the enquiry forms (D-02). Styled to sit inside the existing form designs. */

const ERROR_COLOUR = '#a3302a';

/** Inline error under a field; its id is what the field's aria-describedby points at. */
export function FieldError({ formId, name, errors }: { formId: string; name: string; errors: Record<string, string> }) {
  const message = errors[name];
  if (!message) return null;
  return (
    <span
      id={`${formId}-${name}-error`}
      data-testid={`field-error-${name}`}
      style={{ color: ERROR_COLOUR, fontSize: '12px', fontFamily: '"General Sans", sans-serif', lineHeight: 1.4 }}
    >
      {message}
    </span>
  );
}

/**
 * Honeypot: hidden from people (off-screen, not focusable, hidden from assistive tech), but a
 * form-filling bot fills it in, and the server then discards the submission silently.
 */
export function Honeypot({ value, onChange }: { value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: '1px', height: '1px', overflow: 'hidden' }}>
      <label>
        Website
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={value} onChange={onChange} />
      </label>
    </div>
  );
}

/**
 * Shown when an enquiry was not sent (send failure, missing email setup, rate limit, network):
 * never a success message. Offers WhatsApp and phone from site settings.
 */
export const EnquiryErrorPanel = forwardRef<HTMLDivElement, { error: FormError; whatsappText: string }>(function EnquiryErrorPanel(
  { error, whatsappText },
  ref,
) {
  const s = useSiteSettings();
  const link: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: '44px',
    padding: '10px 18px',
    borderRadius: '100px',
    fontSize: '13px',
    fontWeight: 600,
    textDecoration: 'none',
    fontFamily: '"General Sans", sans-serif',
  };
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-testid="enquiry-error"
      data-code={error.code}
      style={{
        background: '#fff6f4',
        border: `1px solid rgba(163, 48, 42, 0.35)`,
        borderRadius: '16px',
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        outline: 'none',
      }}
    >
      <p style={{ margin: 0, color: ERROR_COLOUR, fontSize: '14px', lineHeight: 1.5, fontFamily: '"General Sans", sans-serif' }}>{error.message}</p>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <a href={whatsappUrl(s.whatsapp, whatsappText)} target="_blank" rel="noopener noreferrer" style={{ ...link, background: '#25D366', color: '#0b3b1f' }}>
          WhatsApp us
        </a>
        <a href={telHref(s.phone)} style={{ ...link, background: '#fff', color: '#633b2c', border: '1px solid rgba(197, 160, 89, 0.45)' }}>
          Call {s.phone}
        </a>
      </div>
    </div>
  );
});
