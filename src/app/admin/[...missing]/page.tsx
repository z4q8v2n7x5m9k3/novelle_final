import { notFound } from 'next/navigation';
import { requireAdminPage } from '@/lib/auth/session';

/**
 * Unknown /admin/* addresses. Without this they would get the prerendered 404 page, whose scripts
 * carry no nonce and are blocked by the admin Content-Security-Policy (P6).
 */
export default async function MissingAdminPage() {
  await requireAdminPage();
  notFound();
}
