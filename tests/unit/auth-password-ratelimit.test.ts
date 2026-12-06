import { describe, expect, it } from 'vitest';
import { newPasswordSchema, passwordIssues } from '@/lib/auth/password';
import { LIMITS, clientIp, normaliseEmail, retryMessage } from '@/lib/auth/rate-limit-policy';
import { limitKey } from '@/lib/auth/rate-limit';
import { parseAdminArgs } from '../../scripts/lib/admin-args';

describe('password rules (A-02, A-03)', () => {
  it.each([
    ['abcdefgh12', []],
    ['Correct horse 9', []],
    ['short1', ['too_short']],
    ['abcdefghijk', ['needs_digit']],
    ['1234567890', ['needs_letter']],
    ['', ['too_short', 'needs_letter', 'needs_digit']],
    [`a1${'x'.repeat(80)}`, ['too_long']],
  ])('%j -> %j', (pw, issues) => {
    expect(passwordIssues(pw)).toEqual(issues);
  });

  it('counts characters, not UTF-16 units, for the minimum', () => {
    expect(passwordIssues('a1😀😀😀😀😀😀😀😀')).toEqual([]);
  });

  it('schema reports mismatched confirmation', () => {
    const r = newPasswordSchema.safeParse({ password: 'abcdefgh12', confirm: 'abcdefgh13' });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(['confirm']);
  });
});

describe('rate-limit policy (A-08)', () => {
  it('matches the spec budgets', () => {
    expect(LIMITS.loginIp).toMatchObject({ windowSeconds: 900, maxHits: 5 });
    expect(LIMITS.loginEmail).toMatchObject({ windowSeconds: 900, maxHits: 5 });
    expect(LIMITS.forgotIp).toMatchObject({ windowSeconds: 3600, maxHits: 3 });
    expect(LIMITS.forgotEmail).toMatchObject({ windowSeconds: 3600, maxHits: 3 });
  });
  it('retryMessage rounds up to whole minutes', () => {
    expect(retryMessage(1)).toBe('Too many attempts. Try again in 1 minute.');
    expect(retryMessage(61)).toBe('Too many attempts. Try again in 2 minutes.');
    expect(retryMessage(900)).toBe('Too many attempts. Try again in 15 minutes.');
    expect(retryMessage(0)).toBe('Too many attempts. Try again in 1 minute.');
  });
  it('clientIp prefers the first x-forwarded-for entry', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7');
    expect(clientIp(new Headers({ 'x-real-ip': '198.51.100.2' }))).toBe('198.51.100.2');
    expect(clientIp(new Headers())).toBe('unknown');
  });
  it('normaliseEmail', () => {
    expect(normaliseEmail('  A@Example.COM ')).toBe('a@example.com');
  });
  it('limitKey hashes the subject and never contains it', () => {
    const key = limitKey(LIMITS.loginEmail, 'a@example.com');
    expect(key).toMatch(/^login:email:[0-9a-f]{64}$/);
    expect(key).not.toContain('example');
    expect(limitKey(LIMITS.loginIp, 'a@example.com')).not.toBe(key);
  });
});

describe('admin:create arguments (A-01)', () => {
  it('parses a valid command', () => {
    expect(parseAdminArgs(['--email', 'Owner@Example.com', '--name', 'Owner Name', '--role=admin'])).toEqual({
      ok: true,
      args: { email: 'owner@example.com', name: 'Owner Name', role: 'admin' },
    });
  });
  it.each([
    [['--email', 'x@y.co', '--name', 'N', '--role', 'superuser']],
    [['--email', 'nope', '--name', 'N', '--role', 'admin']],
    [['--email', 'x@y.co', '--role', 'admin']],
    [['--email', 'x@y.co', '--name', 'N', '--role', 'admin', '--password', 'x']],
    [['--email']],
  ])('rejects %j', (argv) => {
    expect(parseAdminArgs(argv).ok).toBe(false);
  });
});
