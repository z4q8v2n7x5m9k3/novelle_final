// LEGACY: replaced in P3
// Legacy file-based blog API kept until P3. GET stays public (public blog pages); PUT/DELETE require a staff session.
import { NextRequest, NextResponse } from 'next/server';
import { deleteBlog, getBlog, updateBlog } from '@/lib/blog-store';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    const blog = await getBlog(id);
    if (!blog) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(blog);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to load blog' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: RouteContext) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const blog = await updateBlog(id, await req.json());
    if (!blog) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(blog);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to update blog' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  const auth = await requireRole(STAFF);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    await deleteBlog(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to delete blog' }, { status: 500 });
  }
}
