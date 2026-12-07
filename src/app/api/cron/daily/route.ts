import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { serverError } from '@/lib/api/json';

export const dynamic = 'force-dynamic';

const sha256 = (value: string) => createHash('sha256').update(value).digest();

/** Constant-time check of `Authorization: Bearer <CRON_SECRET>`. No secret configured = refused. */
function authorised(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  // Hashing first makes both sides the same length, so nothing about the secret leaks.
  return timingSafeEqual(sha256(request.headers.get('authorization') ?? ''), sha256(`Bearer ${secret}`));
}

/** Vercel Cron, once a day (vercel.json): keeps the database awake and clears old rate limits. */
export async function GET(request: NextRequest) {
  if (!authorised(request)) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  try {
    const { data, error } = await createSupabaseAdminClient().rpc('daily_maintenance');
    if (error) throw new Error(`daily maintenance failed: ${error.message}`);
    return NextResponse.json({ ok: true, rateLimitsDeleted: data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return serverError(err);
  }
}
