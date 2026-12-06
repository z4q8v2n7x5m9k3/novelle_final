import { STAFF } from '@/lib/auth/roles';
import { SEO_KEYS } from '@/lib/validation/settings';
import { settingsRoute } from '@/lib/admin/settings-route';

/** Sitewide and per-page SEO (S-01..S-03). Admins and content editors (P5). */
const route = settingsRoute(STAFF, SEO_KEYS);

export const GET = route.GET;
export const PATCH = route.PATCH;
