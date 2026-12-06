import { describe, expect, it } from 'vitest';
import { isPublicAdminPath, loginUrlFor, safeNextPath } from '@/lib/auth/redirect';

describe('safeNextPath (A-06 open-redirect guard)', () => {
  it.each([
    '/admin',
    '/admin/blog',
    '/admin/users?tab=invited',
    '/admin/blog/edit/123',
  ])('accepts %s', (p) => {
    expect(safeNextPath(p)).toBe(p);
  });

  it.each([
    null,
    undefined,
    '',
    'https://evil.com',
    'http://evil.com/admin',
    '//evil.com',
    '//evil.com/admin',
    '/\\evil.com',
    '\\\\evil.com',
    '/admin\\..\\..\\evil',
    '%2F%2Fevil.com',
    '%252F%252Fevil.com',
    '/%2F%2Fevil.com',
    '/%5Cevil.com',
    'javascript:alert(1)',
    '/javascript:alert(1)',
    'admin',
    '/',
    '/blog',
    '/administrator',
    '/admin/../blog',
    '/admin/%2e%2e/blog',
    '/admin/login',
    '/admin/login?next=/admin',
    '/admin/forgot-password',
    '/admin/auth/confirm',
    '/admin/logout',
    '/admin/\u0000x',
    '/admin\nLocation: https://evil.com',
    `/admin/${'a'.repeat(600)}`,
  ])('rejects %j', (p) => {
    expect(safeNextPath(p as string | null | undefined)).toBe('/admin');
  });

  it('uses the given fallback', () => {
    expect(safeNextPath('https://evil.com', '')).toBe('');
  });

  it('normalises dot segments that stay inside /admin', () => {
    expect(safeNextPath('/admin/blog/../users')).toBe('/admin/users');
  });
});

describe('loginUrlFor / isPublicAdminPath', () => {
  it('carries a safe next path', () => {
    expect(loginUrlFor('/admin/users')).toBe('/admin/login?next=%2Fadmin%2Fusers');
  });
  it('drops next for the dashboard and unsafe paths', () => {
    expect(loginUrlFor('/admin')).toBe('/admin/login');
    expect(loginUrlFor('//evil.com')).toBe('/admin/login');
  });
  it('knows the public pages', () => {
    expect(isPublicAdminPath('/admin/login')).toBe(true);
    expect(isPublicAdminPath('/admin/auth/confirm')).toBe(true);
    expect(isPublicAdminPath('/admin/users')).toBe(false);
    expect(isPublicAdminPath('/admin/loginx')).toBe(false);
  });
});
