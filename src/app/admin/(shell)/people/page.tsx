import { permanentRedirect } from 'next/navigation';

/** Old sidebar path; authors now live at /admin/authors (trainers arrive with courses, P4). */
export default function Page() {
  permanentRedirect('/admin/authors');
}
