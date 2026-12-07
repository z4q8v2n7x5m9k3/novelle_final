import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import PageError from '@/app/error';
import { contentSecurityPolicy, securityHeaders } from '@/lib/security/headers';
import { serverError } from '@/lib/api/json';

const SUPABASE = 'https://abc.supabase.co';
const directive = (csp: string, name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `));

describe('security headers (P6)', () => {
  it('public policy: only our own scripts, the storage host for images, and the three embed hosts', () => {
    const csp = contentSecurityPolicy({ supabaseUrl: `${SUPABASE}/` });
    expect(directive(csp, 'script-src')).toBe("script-src 'self' 'unsafe-inline'");
    expect(directive(csp, 'img-src')).toBe(`img-src 'self' data: blob: ${SUPABASE}`);
    expect(directive(csp, 'frame-src')).toBe("frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com https://www.google.com");
    expect(directive(csp, 'frame-ancestors')).toBe("frame-ancestors 'none'");
    expect(directive(csp, 'object-src')).toBe("object-src 'none'");
    expect(csp).not.toContain('unsafe-eval');
  });

  it('admin policy: scripts need the nonce; no unsafe-inline scripts', () => {
    const script = directive(contentSecurityPolicy({ nonce: 'n0nce', supabaseUrl: SUPABASE }), 'script-src');
    expect(script).toBe("script-src 'self' 'nonce-n0nce' 'strict-dynamic'");
  });

  it('HSTS only on production', () => {
    expect(securityHeaders({ VERCEL_ENV: 'production' })['Strict-Transport-Security']).toContain('max-age=63072000');
    expect(securityHeaders({ VERCEL_ENV: 'preview' })).not.toHaveProperty('Strict-Transport-Security');
    expect(securityHeaders({})['X-Content-Type-Options']).toBe('nosniff');
  });
});

describe('errors never show internals', () => {
  const secret = 'relation "profiles" does not exist at abc.supabase.co';

  it('error page', () => {
    const { container } = render(<PageError error={new Error(secret)} reset={() => {}} />);
    expect(container.textContent).toContain('Something went wrong');
    expect(container.innerHTML).not.toContain('supabase');
  });

  it('API: one JSON shape, no detail', async () => {
    const res = serverError(new Error(secret));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Something went wrong. Please try again.', code: 'SERVER_ERROR' });
  });
});
