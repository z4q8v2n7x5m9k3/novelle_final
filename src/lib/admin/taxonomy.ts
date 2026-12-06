import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Tables } from '@/types/database';
import type { AuthorInput, CategoryInput, TagInput } from '@/lib/validation/taxonomy';

/**
 * Authors, categories and tags (B-11). All reads/writes use the signed-in staff client, so RLS
 * applies on top of requireRole(STAFF). Deleting detaches: post_categories / post_tags cascade
 * and posts.author_id is set null, so no article is ever deleted or orphaned with a dead link.
 */

type Db = SupabaseClient<Database>;

/** The three tables share id/name/slug, so one typed handle is enough for the generic queries. */
const table = (db: Db, kind: TaxonomyKind) => db.from(kind as 'categories');
export type TaxonomyKind = 'authors' | 'categories' | 'tags';

export type AuthorDto = Tables<'authors'> & { postCount: number };
export type TermDto = Tables<'categories'> & { postCount: number };
export type TaxonomyDto = AuthorDto | TermDto;

export class TaxonomyError extends Error {
  constructor(
    public code: 'NOT_FOUND' | 'SLUG_TAKEN' | 'FAILED',
    message: string,
    public status: number,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

const COUNT_RELATION: Record<TaxonomyKind, string> = {
  authors: 'posts',
  categories: 'post_categories',
  tags: 'post_tags',
};

const SINGULAR: Record<TaxonomyKind, string> = { authors: 'author', categories: 'category', tags: 'tag' };

type CountRow = Record<string, unknown> & { [rel: string]: unknown };

function withCount<T>(kind: TaxonomyKind, row: CountRow): T & { postCount: number } {
  const rel = COUNT_RELATION[kind];
  const counted = row[rel] as { count: number }[] | undefined;
  const { [rel]: _drop, ...rest } = row;
  void _drop;
  return { ...(rest as T), postCount: counted?.[0]?.count ?? 0 };
}

function mapWriteError(kind: TaxonomyKind, error: { code?: string; message: string }): never {
  if (error.code === '23505') {
    const msg = `Another ${SINGULAR[kind]} already uses this slug.`;
    throw new TaxonomyError('SLUG_TAKEN', msg, 409, { slug: msg });
  }
  throw new TaxonomyError('FAILED', 'The change could not be saved.', 502);
}

export async function listTaxonomy(db: Db, kind: 'authors'): Promise<AuthorDto[]>;
export async function listTaxonomy(db: Db, kind: 'categories' | 'tags'): Promise<TermDto[]>;
export async function listTaxonomy(db: Db, kind: TaxonomyKind): Promise<TaxonomyDto[]>;
export async function listTaxonomy(db: Db, kind: TaxonomyKind): Promise<TaxonomyDto[]> {
  const { data, error } = await table(db, kind).select(`*, ${COUNT_RELATION[kind]}(count)`).order('name');
  if (error) throw new TaxonomyError('FAILED', `Could not load ${kind}.`, 502);
  return ((data ?? []) as unknown as CountRow[]).map((row) => withCount<TaxonomyDto>(kind, row));
}

type InputFor<K extends TaxonomyKind> = K extends 'authors' ? AuthorInput : K extends 'categories' ? CategoryInput : TagInput;

export async function createTaxonomy<K extends TaxonomyKind>(db: Db, kind: K, input: InputFor<K>): Promise<TaxonomyDto> {
  const { data, error } = await table(db, kind).insert(input as never).select(`*, ${COUNT_RELATION[kind]}(count)`).single();
  if (error || !data) mapWriteError(kind, error ?? { message: 'no row' });
  return withCount<TaxonomyDto>(kind, data as unknown as CountRow);
}

export async function updateTaxonomy<K extends TaxonomyKind>(db: Db, kind: K, id: string, input: InputFor<K>): Promise<TaxonomyDto> {
  const { data, error } = await table(db, kind)
    .update(input as never)
    .eq('id', id)
    .select(`*, ${COUNT_RELATION[kind]}(count)`)
    .maybeSingle();
  if (error) mapWriteError(kind, error);
  if (!data) throw new TaxonomyError('NOT_FOUND', `That ${SINGULAR[kind]} no longer exists.`, 404);
  return withCount<TaxonomyDto>(kind, data as unknown as CountRow);
}

export async function deleteTaxonomy(db: Db, kind: TaxonomyKind, id: string): Promise<void> {
  const { data, error } = await table(db, kind).delete().eq('id', id).select('id');
  if (error) throw new TaxonomyError('FAILED', 'The item could not be deleted.', 502);
  if (!data || data.length === 0) throw new TaxonomyError('NOT_FOUND', `That ${SINGULAR[kind]} no longer exists.`, 404);
}
