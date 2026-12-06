'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMedia, type MediaItem, type MediaPage } from './api';

/** Debounced search + paging over /api/admin/media. */
export function useMediaPage(initial?: MediaPage) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<MediaPage | null>(initial ?? null);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);
  const skipFirst = useRef(Boolean(initial));
  const seq = useRef(0);

  const load = useCallback(async (query: string, p: number) => {
    const mine = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const next = await fetchMedia(query, p);
      if (mine === seq.current) setData(next);
    } catch (err) {
      if (mine === seq.current) setError(err instanceof Error ? err.message : 'Could not load the media library.');
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    const t = window.setTimeout(() => void load(q, page), q ? 250 : 0);
    return () => window.clearTimeout(t);
  }, [q, page, load]);

  const prepend = (item: MediaItem) =>
    setData((d) => (d ? { ...d, items: [item, ...d.items.filter((i) => i.id !== item.id)], total: d.total + 1 } : d));
  const replace = (item: MediaItem) => setData((d) => (d ? { ...d, items: d.items.map((i) => (i.id === item.id ? item : i)) } : d));
  const drop = (id: string) => setData((d) => (d ? { ...d, items: d.items.filter((i) => i.id !== id), total: Math.max(0, d.total - 1) } : d));

  return {
    q,
    setQ: (v: string) => {
      setQ(v);
      setPage(1);
    },
    page,
    setPage,
    data,
    loading,
    error,
    reload: () => load(q, page),
    prepend,
    replace,
    drop,
  };
}
