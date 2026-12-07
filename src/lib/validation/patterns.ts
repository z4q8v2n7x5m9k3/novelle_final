/**
 * Plain patterns shared by server validation (zod) and browser code. Kept free of zod so
 * importing one into a client component does not ship the zod runtime to public pages (P6).
 */

/** Lowercase letters, numbers and single hyphens, e.g. `facial-skin-care`. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
