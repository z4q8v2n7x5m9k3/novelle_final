import { NextResponse } from 'next/server';
import { getCourseOptions } from '@/lib/data/public';

/**
 * Public list of published courses for the enquiry forms (C-08): slug + title in listing order.
 * Cached like the pages (ISR 60 s) and revalidated on every course write.
 */
export const revalidate = 60;

export async function GET() {
  return NextResponse.json({ items: await getCourseOptions() });
}
