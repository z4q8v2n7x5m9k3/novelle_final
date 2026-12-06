import { collectionHandlers } from '@/lib/admin/taxonomy-routes';

/** B-11: list (with post counts) and create. Staff only (requireRole inside the handlers). */
const handlers = collectionHandlers('categories');
export const GET = handlers.GET;
export const POST = handlers.POST;
