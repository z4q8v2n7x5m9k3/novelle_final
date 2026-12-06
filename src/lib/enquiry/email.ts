import { SOURCE_LABEL, enquirySubject, type Enquiry } from './schema';

/**
 * The enquiry email (D-02): branded HTML with every submitted value escaped (no HTML injection),
 * a plain-text alternative, and the subject "New enquiry: <course or General> — <name>". Pure.
 */

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type EnquiryEmail = { subject: string; html: string; text: string };

type Row = { label: string; value: string };

function rows(e: Enquiry, courseTitle: string | null, receivedAt: Date): Row[] {
  const list: Row[] = [
    { label: 'Name', value: e.name },
    { label: 'Email', value: e.email },
    { label: 'Phone', value: e.phone },
    { label: 'Course', value: courseTitle ?? 'General enquiry' },
  ];
  if (e.preferredDate) list.push({ label: 'Preferred visit date', value: e.preferredDate });
  if (e.message) list.push({ label: 'Message', value: e.message });
  list.push({ label: 'Form', value: SOURCE_LABEL[e.source] });
  if (e.source === 'contact') list.push({ label: 'Marketing updates', value: e.marketing ? 'Yes, opted in' : 'No' });
  list.push({
    label: 'Received',
    value: `${receivedAt.toLocaleString('en-GB', { timeZone: 'Asia/Dubai', dateStyle: 'medium', timeStyle: 'short' })} (UAE time)`,
  });
  return list;
}

export function buildEnquiryEmail(e: Enquiry, courseTitle: string | null, receivedAt: Date = new Date()): EnquiryEmail {
  const subject = enquirySubject(courseTitle, e.name);
  const list = rows(e, courseTitle, receivedAt);

  const tableRows = list
    .map(
      (r) =>
        `<tr><th scope="row" style="padding:10px 14px;border-bottom:1px solid #eadfd2;text-align:left;vertical-align:top;width:34%;font-weight:600;color:#633b2c;">${escapeHtml(r.label)}</th>` +
        `<td style="padding:10px 14px;border-bottom:1px solid #eadfd2;color:#2a2118;white-space:pre-wrap;word-break:break-word;">${escapeHtml(r.value)}</td></tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#faf6f0;">
<div style="padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#2a2118;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #eadfd2;border-radius:16px;overflow:hidden;">
    <div style="background:#633b2c;padding:24px 28px;color:#fdf7ef;">
      <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#d3a13f;">Al Novelle · Website enquiry</div>
      <h1 style="margin:8px 0 0;font-size:22px;font-weight:normal;font-family:Georgia,serif;">${escapeHtml(subject)}</h1>
    </div>
    <div style="padding:24px 28px;">
      <p style="margin:0 0 18px;line-height:1.6;color:#6f5a50;">Reply to this email to answer ${escapeHtml(e.name)} directly.</p>
      <table role="presentation" style="border-collapse:collapse;width:100%;font-size:14px;line-height:1.5;">${tableRows}</table>
    </div>
  </div>
</div>
</body></html>`;

  const text = [subject, '', ...list.map((r) => `${r.label}: ${r.value}`), '', `Reply to this email to answer ${e.name} directly.`].join('\n');

  return { subject, html, text };
}
