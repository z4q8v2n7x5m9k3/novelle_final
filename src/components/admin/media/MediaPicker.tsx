'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState } from 'react';
import { Alert, Button, EmptyState, Input, Skeleton } from '@/components/admin/ui';
import { saveAlt, type MediaItem } from './api';
import { MediaGrid } from './MediaGrid';
import { UploadDropzone } from './UploadDropzone';
import { useMediaPage } from './useMediaPage';

export type PickedImage = { id: string; url: string; alt: string; width: number | null; height: number | null };

/**
 * Reusable image chooser (M-05): pick from the library or upload a new image. Alt text is
 * required before an image can be used; a changed alt is saved back to the library.
 */
export function MediaPicker({
  open,
  title = 'Choose an image',
  onClose,
  onSelect,
}: {
  open: boolean;
  title?: string;
  onClose: () => void;
  onSelect: (image: PickedImage) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="adm-dialog adm-dialog--wide"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      data-testid={open ? 'media-picker' : undefined}
    >
      {open && <PickerBody titleId={titleId} title={title} onClose={onClose} onSelect={onSelect} />}
    </dialog>
  );
}

function PickerBody({
  titleId,
  title,
  onClose,
  onSelect,
}: {
  titleId: string;
  title: string;
  onClose: () => void;
  onSelect: (image: PickedImage) => void;
}) {
  const [tab, setTab] = useState<'library' | 'upload'>('library');
  const list = useMediaPage();
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [alt, setAlt] = useState('');
  const [altError, setAltError] = useState<string | null>(null);
  const [uploadAlt, setUploadAlt] = useState('');
  const [busy, setBusy] = useState(false);
  const items = list.data?.items ?? [];

  async function confirmSelected() {
    if (!selected) return;
    const text = alt.trim();
    if (!text) {
      setAltError('Add alt text before using this image.');
      return;
    }
    setBusy(true);
    try {
      if (text !== (selected.alt ?? '')) await saveAlt(selected.id, text);
      onSelect({ id: selected.id, url: selected.url, alt: text, width: selected.width, height: selected.height });
      onClose();
    } catch (err) {
      setAltError(err instanceof Error ? err.message : 'The alt text could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adm-dialog-inner">
      <div className="adm-row" style={{ justifyContent: 'space-between' }}>
        <h2 id={titleId} style={{ fontSize: 22 }}>
          {title}
        </h2>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <div className="adm-tabs" role="tablist" aria-label="Image source">
        <button type="button" role="tab" aria-selected={tab === 'library'} className="adm-tab" onClick={() => setTab('library')}>
          Media library
        </button>
        <button type="button" role="tab" aria-selected={tab === 'upload'} className="adm-tab" onClick={() => setTab('upload')}>
          Upload new
        </button>
      </div>

      {tab === 'library' ? (
        <div className="adm-stack" role="tabpanel">
          <Input label="Search images" type="search" placeholder="File name or alt text" value={list.q} onChange={(e) => list.setQ(e.target.value)} />
          {list.error && <Alert tone="error">{list.error}</Alert>}
          <div className="adm-picker-scroll">
            {list.loading && items.length === 0 ? (
              <div className="adm-media-grid">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} height={150} />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState title={list.q ? 'No images match' : 'No images yet'} description="Upload one from the Upload new tab." />
            ) : (
              <MediaGrid
                items={items}
                selectedId={selected?.id}
                onSelect={(item) => {
                  setSelected(item);
                  setAlt(item.alt ?? '');
                  setAltError(null);
                }}
              />
            )}
          </div>
          {list.data && list.data.pageCount > 1 && (
            <div className="adm-row">
              <Button size="sm" variant="secondary" disabled={list.page <= 1} onClick={() => list.setPage(list.page - 1)}>
                Previous
              </Button>
              <span className="adm-muted">
                Page {list.page} of {list.data.pageCount}
              </span>
              <Button size="sm" variant="secondary" disabled={list.page >= list.data.pageCount} onClick={() => list.setPage(list.page + 1)}>
                Next
              </Button>
            </div>
          )}
          {selected && (
            <div className="adm-picker-selected">
              <Image src={selected.url} alt="" width={96} height={72} className="adm-media-thumb" style={{ width: 96, height: 72 }} />
              <div style={{ flex: 1 }}>
                <Input label="Alt text" required value={alt} maxLength={300} error={altError} onChange={(e) => setAlt(e.target.value)} />
              </div>
            </div>
          )}
          <div className="adm-dialog-actions">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void confirmSelected()} disabled={!selected} loading={busy}>
              Use image
            </Button>
          </div>
        </div>
      ) : (
        <div className="adm-stack" role="tabpanel">
          <Input
            label="Alt text"
            required
            hint="Describe the image first. You can change it later."
            value={uploadAlt}
            maxLength={300}
            onChange={(e) => setUploadAlt(e.target.value)}
          />
          {uploadAlt.trim() ? (
            <UploadDropzone
              multiple={false}
              alt={uploadAlt.trim()}
              label="Choose image"
              onUploaded={(m) => {
                onSelect({ id: m.id, url: m.url, alt: uploadAlt.trim(), width: m.width, height: m.height });
                onClose();
              }}
            />
          ) : (
            <p className="adm-hint">Enter alt text to enable the upload.</p>
          )}
        </div>
      )}
    </div>
  );
}
