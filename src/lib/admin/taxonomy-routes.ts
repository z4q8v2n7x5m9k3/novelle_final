import 'server-only';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/session';
import { STAFF } from '@/lib/auth/roles';
import { jsonError, jsonOk, readJson, serverError } from '@/lib/api/json';
import { authorInputSchema, categoryInputSchema, tagInputSchema } from '@/lib/validation/taxonomy';
import { TaxonomyError, createTaxonomy, deleteTaxonomy, listTaxonomy, updateTaxonomy, type TaxonomyKind } from './taxonomy';
import { revalidateBlog } from './revalidate';

/** Route Handlers for /api/admin/{authors,categories,tags} (B-11). Staff only. */

const SCHEMAS = { authors: authorInputSchema, categories: categoryInputSchema, tags: tagInputSchema } as const;
type Ctx = { params: Promise<{ id: string }> };

function fail(err: unknown) {
  if (err instanceof TaxonomyError) {
    return jsonError(err.status, err.message, err.code, err.fieldErrors ? { fieldErrors: err.fieldErrors } : undefined);
  }
  return serverError(err);
}

async function idFrom(ctx: Ctx): Promise<string | null> {
  const parsed = z.uuid().safeParse((await ctx.params).id);
  return parsed.success ? parsed.data : null;
}

export function collectionHandlers(kind: TaxonomyKind) {
  return {
    async GET() {
      const auth = await requireRole(STAFF);
      if (!auth.ok) return auth.response;
      try {
        return jsonOk({ items: await listTaxonomy(auth.session.supabase, kind) });
      } catch (err) {
        return fail(err);
      }
    },
    async POST(req: NextRequest) {
      const auth = await requireRole(STAFF);
      if (!auth.ok) return auth.response;
      const body = await readJson(req, SCHEMAS[kind]);
      if (!body.ok) return body.response;
      try {
        const item = await createTaxonomy(auth.session.supabase, kind, body.data as never);
        return jsonOk({ item }, 201);
      } catch (err) {
        return fail(err);
      }
    },
  };
}

export function itemHandlers(kind: TaxonomyKind) {
  return {
    async PATCH(req: NextRequest, ctx: Ctx) {
      const auth = await requireRole(STAFF);
      if (!auth.ok) return auth.response;
      const id = await idFrom(ctx);
      if (!id) return jsonError(404, 'Not found.', 'NOT_FOUND');
      const body = await readJson(req, SCHEMAS[kind]);
      if (!body.ok) return body.response;
      try {
        const item = await updateTaxonomy(auth.session.supabase, kind, id, body.data as never);
        revalidateBlog();
        return jsonOk({ item });
      } catch (err) {
        return fail(err);
      }
    },
    async DELETE(_req: NextRequest, ctx: Ctx) {
      const auth = await requireRole(STAFF);
      if (!auth.ok) return auth.response;
      const id = await idFrom(ctx);
      if (!id) return jsonError(404, 'Not found.', 'NOT_FOUND');
      try {
        await deleteTaxonomy(auth.session.supabase, kind, id);
        revalidateBlog();
        return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
      } catch (err) {
        return fail(err);
      }
    },
  };
}
