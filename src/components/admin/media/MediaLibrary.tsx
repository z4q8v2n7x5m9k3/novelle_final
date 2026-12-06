'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { Alert, Button, Card, ConfirmDialog, EmptyState, Input, Skeleton, useToast } from '@/components/admin/ui';
import { formatDateTime } from '@/lib/admin/format';
import { describeUsage, fetchUsage, formatBytes, removeMedia, saveAlt, usageHref, type MediaItem, type MediaPage, type MediaUsage } from './api';
import { MediaGrid } from './MediaGrid';
import { UploadDropzone } from './UploadDropzone';
import { useMediaPage } from './useMediaPage';

/** /admin/media (M-01..M-05): search, upload, alt text, copy URL, guarded delete. */
export function MediaLibrary({ initial }: { initial: MediaPage }) {
  const list = useMediaPage(initial);
  const toast = useToast();
  const [selected, setSelected] = useState<MediaItem | null>(null);

  const items = list.data?.items ?? [];

  return (
    <div className="adm-media-layout">
      <div className="adm-stack">
        <Card title="Upload">
          <UploadDropzone
            onUploaded={(m) => {
              const item: MediaItem = { ...m, bytes: null, createdAt: new Date().toISOString() };
              list.prepend(item);
              toast.show(`${m.name} uploaded.`);
            }}
          />
        </Card>

        <div className="adm-row" style={{ alignItems: 'flex-end' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <Input
              label="Search images"
              type="search"
              placeholder="File name or alt text"
              value={list.q}
              onChange={(e) => list.setQ(e.target.value)}
            />
          </div>
          {list.data && (
            <p className="adm-muted" aria-live="polite" style={{ paddingBottom: 10 }}>
              {list.data.total} {list.data.total === 1 ? 'image' : 'images'}
            </p>
          )}
        </div>

        {list.error && (
          <Alert tone="error">
            {list.error}{' '}
            <Button size="sm" variant="secondary" onClick={() => void list.reload()}>
              Try again
            </Button>
          </Alert>
        )}

        {list.loading && items.length === 0 ? (
          <div className="adm-media-grid">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} height={180} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title={list.q ? 'No images match' : 'No images yet'}
            description={list.q ? 'Try another word.' : 'Upload your first image above.'}
          />
        ) : (
          <MediaGrid items={items} selectedId={selected?.id} onSelect={setSelected} />
        )}

        {list.data && list.data.pageCount > 1 && (
          <nav className="adm-row" aria-label="Pages">
            <Button size="sm" variant="secondary" disabled={list.page <= 1} onClick={() => list.setPage(list.page - 1)}>
              Previous
            </Button>
            <span className="adm-muted">
              Page {list.page} of {list.data.pageCount}
            </span>
            <Button size="sm" variant="secondary" disabled={list.page >= list.data.pageCount} onClick={() => list.setPage(list.page + 1)}>
              Next
            </Button>
          </nav>
        )}
      </div>

      {selected && (
        <MediaDetails
          key={selected.id}
          item={selected}
          onClose={() => setSelected(null)}
          onSaved={(item) => {
            list.replace(item);
            setSelected(item);
          }}
          onDeleted={(id) => {
            list.drop(id);
            setSelected(null);
          }}
        />
      )}
    </div>
  );
}

function MediaDetails({
  item,
  onClose,
  onSaved,
  onDeleted,
}: {
  item: MediaItem;
  onClose: () => void;
  onSaved: (item: MediaItem) => void;
  onDeleted: (id: string) => void;
}) {
  const toast = useToast();
  const [alt, setAlt] = useState(item.alt ?? '');
  const [saving, setSaving] = useState(false);
  const [altError, setAltError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [checking, setChecking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [usage, setUsage] = useState<MediaUsage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSaveAlt() {
    setSaving(true);
    setAltError(null);
    try {
      onSaved(await saveAlt(item.id, alt.trim()));
      toast.show('Alt text saved.');
    } catch (err) {
      setAltError(err instanceof Error ? err.message : 'The alt text could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(item.url);
      toast.show('Image URL copied.');
    } catch {
      toast.show('Copy failed. Select the URL and copy it manually.', 'error');
    }
  }

  async function askDelete() {
    setChecking(true);
    setError(null);
    try {
      const found = await fetchUsage(item.id);
      setUsage(found);
      if (found.length === 0) setConfirming(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check where this image is used.');
    } finally {
      setChecking(false);
    }
  }

  async function doDelete() {
    setDeleting(true);
    const res = await removeMedia(item.id);
    setDeleting(false);
    setConfirming(false);
    if (res.ok) {
      toast.show(`${item.name} deleted.`);
      onDeleted(item.id);
      return;
    }
    if (res.usage) setUsage(res.usage);
    setError(res.error);
  }

  return (
    <aside className="adm-card adm-media-details" aria-labelledby="media-details-title">
      <div className="adm-row" style={{ justifyContent: 'space-between' }}>
        <h2 id="media-details-title" className="adm-card-title">
          Image details
        </h2>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <Image src={item.url} alt={item.alt ?? ''} width={item.width ?? 600} height={item.height ?? 400} sizes="360px" className="adm-media-preview" />
      <dl className="adm-meta">
        <dt>File</dt>
        <dd>{item.name}</dd>
        {item.width && item.height && (
          <>
            <dt>Size</dt>
            <dd>
              {item.width} × {item.height}px {formatBytes(item.bytes) && `· ${formatBytes(item.bytes)}`}
            </dd>
          </>
        )}
        <dt>Uploaded</dt>
        <dd>{formatDateTime(item.createdAt)}</dd>
      </dl>

      <Input
        label="Alt text"
        hint="Describe the image for people who cannot see it. Required before it can be used on the site."
        value={alt}
        maxLength={300}
        error={altError}
        onChange={(e) => setAlt(e.target.value)}
      />
      <div className="adm-row">
        <Button onClick={() => void onSaveAlt()} loading={saving} disabled={alt.trim() === (item.alt ?? '')}>
          Save alt text
        </Button>
        <Button variant="secondary" onClick={() => void copyUrl()}>
          Copy URL
        </Button>
      </div>
      <p className="adm-code" data-testid="media-url">
        {item.url}
      </p>

      {error && <Alert tone="error">{error}</Alert>}
      {usage && usage.length > 0 && (
        <Alert tone="error">
          <p>This image is in use, so it cannot be deleted. Remove it from:</p>
          <ul data-testid="media-usage">
            {usage.map((u, i) => (
              <li key={`${u.entity_id}-${u.field}-${i}`}>
                <Link href={usageHref(u)}>{describeUsage(u)}</Link>
              </li>
            ))}
          </ul>
        </Alert>
      )}
      <Button variant="danger" onClick={() => void askDelete()} loading={checking} loadingLabel="Checking…">
        Delete image
      </Button>

      <ConfirmDialog
        open={confirming}
        title={`Delete ${item.name}?`}
        confirmLabel="Delete image"
        busy={deleting}
        onConfirm={() => void doDelete()}
        onCancel={() => setConfirming(false)}
      >
        The file is removed from storage. This cannot be undone.
      </ConfirmDialog>
    </aside>
  );
}
