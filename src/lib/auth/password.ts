import { z } from 'zod';

/**
 * Admin password policy (A-02, A-03). Mirrors the Supabase Auth setting (minimum 10, letters and
 * digits; FINAL_RUNBOOK 3a) so users get a clear message before the server rejects it.
 * 72 bytes is bcrypt's limit; Supabase rejects anything longer.
 */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_BYTES = 72;

export type PasswordIssue = 'too_short' | 'too_long' | 'needs_letter' | 'needs_digit';

export const PASSWORD_ISSUE_MESSAGES: Record<PasswordIssue, string> = {
  too_short: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
  too_long: 'Use a shorter password (at most 72 bytes).',
  needs_letter: 'Include at least one letter.',
  needs_digit: 'Include at least one number.',
};

export function passwordIssues(password: string): PasswordIssue[] {
  const issues: PasswordIssue[] = [];
  if ([...password].length < PASSWORD_MIN_LENGTH) issues.push('too_short');
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) issues.push('too_long');
  if (!/[A-Za-z]/.test(password)) issues.push('needs_letter');
  if (!/[0-9]/.test(password)) issues.push('needs_digit');
  return issues;
}

export const newPasswordSchema = z
  .object({
    password: z.string(),
    confirm: z.string(),
  })
  .superRefine((value, ctx) => {
    for (const issue of passwordIssues(value.password)) {
      ctx.addIssue({ code: 'custom', path: ['password'], message: PASSWORD_ISSUE_MESSAGES[issue] });
    }
    if (value.password !== value.confirm) {
      ctx.addIssue({ code: 'custom', path: ['confirm'], message: 'The two passwords do not match.' });
    }
  });
