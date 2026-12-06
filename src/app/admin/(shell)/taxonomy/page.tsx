import { permanentRedirect } from 'next/navigation';

/** Old sidebar path; categories and tags now live at /admin/categories and /admin/tags. */
export default function Page() {
  permanentRedirect('/admin/categories');
}
