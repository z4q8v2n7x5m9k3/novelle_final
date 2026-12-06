'use client';

import Image from 'next/image';
import type { MediaItem } from './api';

/** Thumbnail grid. Each tile is a button; `selectedId` marks the active one. */
export function MediaGrid({
  items,
  selectedId,
  onSelect,
}: {
  items: MediaItem[];
  selectedId?: string | null;
  onSelect: (item: MediaItem) => void;
}) {
  return (
    <ul className="adm-media-grid" aria-label="Images">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            className="adm-media-tile"
            aria-pressed={selectedId === item.id}
            onClick={() => onSelect(item)}
            data-testid="media-tile"
          >
            <Image src={item.url} alt={item.alt ?? ''} width={240} height={180} sizes="200px" className="adm-media-thumb" />
            <span className="adm-media-caption">
              <span className="adm-media-name">{item.name}</span>
              {!item.alt && <span className="adm-badge adm-badge--danger">No alt text</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
