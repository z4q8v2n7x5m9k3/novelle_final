import Link from 'next/link';

/** Categories / Tags switcher (one sidebar entry, two pages). */
export function TaxonomyTabs({ current }: { current: 'categories' | 'tags' }) {
  return (
    <nav className="adm-tabs" aria-label="Categories and tags">
      <Link href="/admin/categories" className="adm-tab" aria-current={current === 'categories' ? 'page' : undefined}>
        Categories
      </Link>
      <Link href="/admin/tags" className="adm-tab" aria-current={current === 'tags' ? 'page' : undefined}>
        Tags
      </Link>
    </nav>
  );
}
