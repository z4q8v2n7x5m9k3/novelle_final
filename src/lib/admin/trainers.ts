import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Tables } from '@/types/database';
import type { TrainerInput } from '@/lib/validation/trainer';

/**
 * Trainers (C-05). Staff client, so RLS applies on top of requireRole(STAFF). Deleting a trainer
 * detaches it from its courses (course_trainers cascades); the courses themselves are kept. The
 * admin confirm dialog lists those courses first.
 */

type Db = SupabaseClient<Database>;

export type TrainerDto = Tables<'trainers'> & { courses: { id: string; title: string; slug: string; status: string }[] };

export class TrainerError extends Error {
  constructor(
    public code: 'NOT_FOUND' | 'SLUG_TAKEN' | 'FAILED',
    message: string,
    public status: number,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

const SELECT = '*, course_trainers(course:courses(id, title, slug, status))' as const;

type Row = Tables<'trainers'> & { course_trainers: { course: { id: string; title: string; slug: string; status: string } | null }[] };

function shape(row: unknown): TrainerDto {
  const { course_trainers, ...trainer } = row as Row;
  return {
    ...trainer,
    courses: course_trainers
      .map((ct) => ct.course)
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .sort((a, b) => a.title.localeCompare(b.title)),
  };
}

function mapWriteError(error: { code?: string; message: string }): never {
  if (error.code === '23505') {
    const msg = 'Another trainer already uses this slug.';
    throw new TrainerError('SLUG_TAKEN', msg, 409, { slug: msg });
  }
  throw new TrainerError('FAILED', 'The trainer could not be saved.', 502);
}

export async function listTrainers(db: Db): Promise<TrainerDto[]> {
  const { data, error } = await db.from('trainers').select(SELECT).order('name');
  if (error) throw new TrainerError('FAILED', 'Could not load trainers.', 502);
  return (data ?? []).map(shape);
}

export async function createTrainer(db: Db, input: TrainerInput): Promise<TrainerDto> {
  const { data, error } = await db.from('trainers').insert(input).select(SELECT).single();
  if (error || !data) mapWriteError(error ?? { message: 'no row' });
  return shape(data);
}

export async function updateTrainer(db: Db, id: string, input: TrainerInput): Promise<TrainerDto> {
  const { data, error } = await db.from('trainers').update(input).eq('id', id).select(SELECT).maybeSingle();
  if (error) mapWriteError(error);
  if (!data) throw new TrainerError('NOT_FOUND', 'That trainer no longer exists.', 404);
  return shape(data);
}

/** Returns the slugs of the courses it was detached from (to revalidate their pages). */
export async function deleteTrainer(db: Db, id: string): Promise<string[]> {
  const { data: links } = await db.from('course_trainers').select('course:courses(slug)').eq('trainer_id', id);
  const { data, error } = await db.from('trainers').delete().eq('id', id).select('id');
  if (error) throw new TrainerError('FAILED', 'The trainer could not be deleted.', 502);
  if (!data || data.length === 0) throw new TrainerError('NOT_FOUND', 'That trainer no longer exists.', 404);
  return ((links ?? []) as unknown as { course: { slug: string } | null }[]).map((l) => l.course?.slug).filter((s): s is string => Boolean(s));
}
