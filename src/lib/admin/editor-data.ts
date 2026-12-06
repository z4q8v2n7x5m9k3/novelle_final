import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { listTaxonomy } from './taxonomy';

/** Authors, categories and tags for the post editor's pickers. */
export async function editorLookups(db: SupabaseClient<Database>) {
  const [authors, categories, tags] = await Promise.all([
    listTaxonomy(db, 'authors'),
    listTaxonomy(db, 'categories'),
    listTaxonomy(db, 'tags'),
  ]);
  const term = (t: { id: string; name: string; slug: string }) => ({ id: t.id, name: t.name, slug: t.slug });
  return {
    authors: authors.map((a) => ({ id: a.id, name: a.name })),
    categories: categories.map(term),
    tags: tags.map(term),
  };
}
