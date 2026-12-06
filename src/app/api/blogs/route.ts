// LEGACY: replaced in P3
// Legacy file-based blog API kept until the Supabase blog CMS (P3). GET stays public: the current public blog pages read it. Writes require a staff session.
import { NextRequest, NextResponse } from 'next/server';
import { createBlog, listBlogs } from '@/lib/blog-store';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';

export async function GET() {
  try {
    return NextResponse.json(await listBlogs());
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to load blogs' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;

  try {
    const blog = await createBlog(await req.json());
    return NextResponse.json(blog, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to create blog' }, { status: 500 });
  }
}
