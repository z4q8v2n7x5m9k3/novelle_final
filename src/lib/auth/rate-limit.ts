import 'server-only';
import { createHash } from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { LimitRule } from './rate-limit-policy';

export type LimitCheck = { rule: LimitRule; subject: string };
export type LimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

/** Bucket key: rule name + SHA-256 of the subject, so no raw email or IP is stored. */
export function limitKey(rule: LimitRule, subject: string): string {
  return `${rule.name}:${createHash('sha256').update(subject).digest('hex')}`;
}

function serviceRoleConfigured(): boolean {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Records one hit against every rule and reports whether all of them still allow it.
 * Every rule is hit (not short-circuited) so per-IP and per-email counters both advance.
 *
 * Without a service-role key the limiter cannot reach the database. In production that fails
 * closed (the request is refused); in development it is skipped so a fresh checkout can sign
 * in before the key is pasted (DECISIONS #33).
 */
export async function consumeLimits(checks: LimitCheck[]): Promise<LimitResult> {
  if (!serviceRoleConfigured()) {
    return process.env.NODE_ENV === 'production' ? { ok: false, retryAfterSeconds: 60 } : { ok: true };
  }

  const db = createSupabaseAdminClient();
  const blocked: LimitCheck[] = [];
  for (const check of checks) {
    const { data, error } = await db.rpc('hit_rate_limit', {
      key: limitKey(check.rule, check.subject),
      window_seconds: check.rule.windowSeconds,
      max_hits: check.rule.maxHits,
    });
    if (error) throw new Error(`rate limiter unavailable: ${error.message}`);
    if (data !== true) blocked.push(check);
  }
  if (blocked.length === 0) return { ok: true };

  let retryAfterSeconds = 0;
  for (const check of blocked) {
    const { data } = await db.rpc('rate_limit_retry_after', {
      key: limitKey(check.rule, check.subject),
      window_seconds: check.rule.windowSeconds,
    });
    retryAfterSeconds = Math.max(retryAfterSeconds, typeof data === 'number' ? data : check.rule.windowSeconds);
  }
  return { ok: false, retryAfterSeconds };
}
