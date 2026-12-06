'use client';

/** Browser calls for the media library (M-01..M-05). Every route re-checks the role server-side. */

export type MediaItem = {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
  alt: string | null;
  name: string;
  createdAt: string;
};

export type MediaUsage = { entity_type: string; entity_id: string; label: string; field: string };

export type MediaPage = { items: MediaItem[]; total: number; page: number; pageSize: number; pageCount: number };

async function body<T>(res: Response): Promise<T & { error?: string }> {
  if (res.status === 204) return {} as T & { error?: string };
  return res.json().catch(() => ({ error: 'Unexpected response from the server.' }));
}

export async function fetchMedia(q: string, page: number): Promise<MediaPage> {
  const res = await fetch(`/api/admin/media?q=${encodeURIComponent(q)}&page=${page}`, { cache: 'no-store' });
  const data = await body<MediaPage>(res);
  if (!res.ok) throw new Error(data.error ?? 'Could not load the media library.');
  return data;
}

export async function saveAlt(id: string, alt: string): Promise<MediaItem> {
  const res = await fetch(`/api/admin/media/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ alt }),
  });
  const data = await body<MediaItem>(res);
  if (!res.ok) throw new Error(data.error ?? 'The alt text could not be saved.');
  return data;
}

export async function fetchUsage(id: string): Promise<MediaUsage[]> {
  const res = await fetch(`/api/admin/media/${id}`, { cache: 'no-store' });
  const data = await body<{ usage: MediaUsage[] }>(res);
  if (!res.ok) throw new Error(data.error ?? 'Could not check where this image is used.');
  return data.usage ?? [];
}

export async function removeMedia(id: string): Promise<{ ok: true } | { ok: false; error: string; usage?: MediaUsage[] }> {
  const res = await fetch(`/api/admin/media/${id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
  if (res.ok) return { ok: true };
  const data = await body<{ usage?: MediaUsage[] }>(res);
  return { ok: false, error: data.error ?? 'The image could not be deleted.', usage: data.usage };
}

export function formatBytes(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const ENTITY_LABELS: Record<string, string> = {
  post: 'Blog post',
  course: 'Course',
  trainer: 'Trainer',
  author: 'Author',
};

export function describeUsage(u: MediaUsage): string {
  return `${ENTITY_LABELS[u.entity_type] ?? u.entity_type}: ${u.label} (${u.field})`;
}

/** Where to go to remove the image from that place. */
export function usageHref(u: MediaUsage): string {
  switch (u.entity_type) {
    case 'post':
      return `/admin/blog/${u.entity_id}`;
    case 'author':
      return '/admin/authors';
    case 'trainer':
      return '/admin/people';
    default:
      return '/admin/courses';
  }
}
