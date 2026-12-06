import 'server-only';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Tables } from '@/types/database';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { processImage } from '@/lib/media/process';
import { storagePathFor } from '@/lib/media/rules';

/**
 * Media library (M-01..M-05). Reads and row writes use the signed-in staff client (RLS applies);
 * Storage writes use the service-role client, because the bucket has no client write policies
 * (DECISIONS #15). Every caller must have passed requireRole(STAFF) first.
 */

export const MEDIA_BUCKET = 'media';
export type MediaAsset = Tables<'media_assets'>;
export type MediaUsage = { entity_type: string; entity_id: string; label: string; field: string };
export type MediaDto = {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
  alt: string | null;
  name: string;
  createdAt: string;
};

type Db = SupabaseClient<Database>;

export class MediaError extends Error {
  constructor(
    public code: 'NOT_FOUND' | 'IN_USE' | 'FAILED',
    message: string,
    public status: number,
    public usage?: MediaUsage[],
  ) {
    super(message);
  }
}

export function toMediaDto(row: MediaAsset): MediaDto {
  return {
    id: row.id,
    url: row.public_url,
    width: row.width,
    height: row.height,
    bytes: row.bytes,
    alt: row.alt,
    name: row.original_name ?? row.storage_path.split('/').pop() ?? row.storage_path,
    createdAt: row.created_at,
  };
}

/** PostgREST `or` filter values must not contain its syntax characters. */
function searchTerm(q: string): string {
  return q.replace(/[%,()*\\]/g, ' ').trim().slice(0, 80);
}

export async function listMedia(db: Db, opts: { q?: string; page?: number; pageSize?: number }) {
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(opts.pageSize ?? 48)));
  let query = db.from('media_assets').select('*', { count: 'exact' }).order('created_at', { ascending: false });
  const term = searchTerm(opts.q ?? '');
  if (term) query = query.or(`original_name.ilike.%${term}%,alt.ilike.%${term}%,storage_path.ilike.%${term}%`);
  const from = (page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error) throw new MediaError('FAILED', 'Could not load the media library.', 502);
  const total = count ?? 0;
  return { items: (data ?? []).map(toMediaDto), total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function uploadMedia(
  db: Db,
  input: { bytes: Uint8Array; originalName: string; alt: string | null; userId: string },
): Promise<MediaDto> {
  const processed = await processImage(input.bytes); // throws UploadRejected (400) on bad input
  const id = randomUUID();
  const path = storagePathFor(input.originalName, id);
  const storage = createSupabaseAdminClient().storage.from(MEDIA_BUCKET);

  const { error: upError } = await storage.upload(path, processed.data, {
    contentType: 'image/webp',
    cacheControl: '31536000',
    upsert: false,
  });
  if (upError) throw new MediaError('FAILED', 'The image could not be stored. Please try again.', 502);
  const publicUrl = storage.getPublicUrl(path).data.publicUrl;

  const { data, error } = await db
    .from('media_assets')
    .insert({
      id,
      storage_path: path,
      public_url: publicUrl,
      width: processed.width,
      height: processed.height,
      bytes: processed.bytes,
      alt: input.alt,
      original_name: input.originalName.slice(0, 255),
      uploaded_by: input.userId,
    })
    .select('*')
    .single();
  if (error || !data) {
    await storage.remove([path]);
    throw new MediaError('FAILED', 'The image could not be saved. Please try again.', 502);
  }
  return toMediaDto(data);
}

export async function updateMediaAlt(db: Db, id: string, alt: string | null): Promise<MediaDto> {
  const { data, error } = await db.from('media_assets').update({ alt }).eq('id', id).select('*').maybeSingle();
  if (error) throw new MediaError('FAILED', 'The alt text could not be saved.', 502);
  if (!data) throw new MediaError('NOT_FOUND', 'That image no longer exists.', 404);
  return toMediaDto(data);
}

export async function mediaUsage(db: Db, url: string): Promise<MediaUsage[]> {
  const { data, error } = await db.rpc('media_usage', { p_url: url });
  if (error) throw new MediaError('FAILED', 'Could not check where this image is used.', 502);
  return data ?? [];
}

/** Deletes the object and the row, unless the image is referenced anywhere (M-04 guard). */
export async function deleteMedia(db: Db, id: string): Promise<void> {
  const { data: row, error } = await db.from('media_assets').select('*').eq('id', id).maybeSingle();
  if (error) throw new MediaError('FAILED', 'Could not load that image.', 502);
  if (!row) throw new MediaError('NOT_FOUND', 'That image no longer exists.', 404);

  const usage = await mediaUsage(db, row.public_url);
  if (usage.length > 0) {
    throw new MediaError('IN_USE', 'This image is still in use. Remove it from these places first.', 409, usage);
  }
  const { error: rmError } = await createSupabaseAdminClient().storage.from(MEDIA_BUCKET).remove([row.storage_path]);
  if (rmError) throw new MediaError('FAILED', 'The image file could not be deleted.', 502);
  const { error: delError } = await db.from('media_assets').delete().eq('id', id);
  if (delError) throw new MediaError('FAILED', 'The image record could not be deleted.', 502);
}
