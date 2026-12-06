import 'server-only';
import type { EnquiryEmail } from './email';

/**
 * Sends the enquiry email through Resend (D-02). Never logs the API key or the enquirer's details.
 *
 * Env (see .env.example / FINAL_RUNBOOK §5):
 *  - RESEND_API_KEY      required; missing → { ok: false, reason: 'not_configured' } (the form shows
 *                        an error, never success).
 *  - ENQUIRY_TO_EMAIL    required: the admissions inbox.
 *  - ENQUIRY_FROM_EMAIL  optional until novelle.ae is verified in Resend; defaults to Resend's
 *                        shared onboarding sender, which Resend always allows.
 *  - RESEND_API_URL      test-only override of the API base (Playwright points it at a local mock).
 *                        Ignored on the Vercel production deployment.
 */

export const INTERIM_FROM = 'Al Novelle Website <onboarding@resend.dev>';
const RESEND_API = 'https://api.resend.com';
const TIMEOUT_MS = 10_000;

export type SendResult = { ok: true; id: string | null } | { ok: false; reason: 'not_configured' | 'failed' };

export type EmailConfig = { apiKey: string; to: string; from: string; apiBase: string };

export function emailConfig(env: Record<string, string | undefined> = process.env): EmailConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  const to = env.ENQUIRY_TO_EMAIL?.trim();
  if (!apiKey || !to) return null;
  const override = env.VERCEL_ENV === 'production' ? undefined : env.RESEND_API_URL?.trim();
  return { apiKey, to, from: env.ENQUIRY_FROM_EMAIL?.trim() || INTERIM_FROM, apiBase: (override || RESEND_API).replace(/\/+$/, '') };
}

export async function sendEnquiryEmail(email: EnquiryEmail, replyTo: string, config: EmailConfig | null = emailConfig()): Promise<SendResult> {
  if (!config) return { ok: false, reason: 'not_configured' };
  try {
    const res = await fetch(`${config.apiBase}/emails`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: config.from,
        to: [config.to],
        reply_to: replyTo,
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, reason: 'failed' };
    const data = (await res.json().catch(() => null)) as { id?: string } | null;
    return { ok: true, id: data?.id ?? null };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
