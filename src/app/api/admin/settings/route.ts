import { ADMIN_ONLY } from '@/lib/auth/roles';
import { SITE_KEYS } from '@/lib/validation/settings';
import { settingsRoute } from '@/lib/admin/settings-route';

/** Site settings (contact, hours, social, business info, homepage content). Admin only (P5). */
const route = settingsRoute(ADMIN_ONLY, SITE_KEYS);

export const GET = route.GET;
export const PATCH = route.PATCH;
