import Link from 'next/link';

/** Authors / Trainers switcher (one sidebar entry, two pages). */
export function PeopleTabs({ current }: { current: 'authors' | 'trainers' }) {
  return (
    <nav className="adm-tabs" aria-label="Authors and trainers">
      <Link href="/admin/authors" className="adm-tab" aria-current={current === 'authors' ? 'page' : undefined}>
        Authors
      </Link>
      <Link href="/admin/trainers" className="adm-tab" aria-current={current === 'trainers' ? 'page' : undefined}>
        Trainers
      </Link>
    </nav>
  );
}
