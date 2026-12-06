import { itemHandlers } from '@/lib/admin/taxonomy-routes';

/** B-11: rename/edit and delete (detaches from posts). Staff only (requireRole inside the handlers). */
const handlers = itemHandlers('categories');
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
