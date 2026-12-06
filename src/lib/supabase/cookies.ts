/**
 * Auth cookie hardening (A-04). Every Supabase auth cookie the server writes is httpOnly
 * (no script can read the session), Secure in production, SameSite=Lax and scoped to the
 * whole site. All auth flows run on the server (Server Functions and route handlers), so the
 * browser never needs to read these cookies.
 */
export type CookieOptionsLike = {
  domain?: string;
  path?: string;
  maxAge?: number;
  expires?: Date;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'lax' | 'strict' | 'none' | boolean;
  priority?: 'low' | 'medium' | 'high';
  partitioned?: boolean;
};

export function hardenCookieOptions<T extends CookieOptionsLike | undefined>(options: T): CookieOptionsLike {
  return {
    ...(options ?? {}),
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  };
}
