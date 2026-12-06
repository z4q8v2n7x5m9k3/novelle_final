'use client';

import { useId, useRef, useState, type DragEvent } from 'react';
import { ACCEPT_ATTRIBUTE } from '@/lib/media/rules';
import { clientRejection, uploadImage, type UploadedMedia } from '@/lib/media/client-upload';
import { Button } from '@/components/admin/ui';

type QueueItem = { key: string; name: string; progress: number; status: 'uploading' | 'done' | 'error'; error?: string };

/**
 * Drag-and-drop or button upload (M-02): several files at once, one progress bar each, and a
 * per-file error that does not stop the others. Files upload one after another so the per-user
 * rate limit and the server's memory stay predictable.
 */
export function UploadDropzone({
  onUploaded,
  multiple = true,
  alt,
  label = 'Upload images',
}: {
  onUploaded: (media: UploadedMedia) => void;
  multiple?: boolean;
  /** Alt text sent with the upload (the picker asks for it first). */
  alt?: string;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [over, setOver] = useState(false);
  const busy = queue.some((q) => q.status === 'uploading');

  const patch = (key: string, next: Partial<QueueItem>) =>
    setQueue((all) => all.map((q) => (q.key === key ? { ...q, ...next } : q)));

  async function handle(files: FileList | File[]) {
    const list = Array.from(files).slice(0, multiple ? 20 : 1);
    if (list.length === 0) return;
    const items = list.map((f, i) => ({ file: f, key: `${Date.now()}-${i}-${f.name}` }));
    setQueue((all) => [
      ...all.filter((q) => q.status === 'uploading'),
      ...items.map(({ file, key }) => {
        const rejection = clientRejection(file);
        return rejection
          ? { key, name: file.name, progress: 0, status: 'error' as const, error: rejection }
          : { key, name: file.name, progress: 0, status: 'uploading' as const };
      }),
    ]);
    for (const { file, key } of items) {
      if (clientRejection(file)) continue;
      try {
        const media = await uploadImage(file, { alt, onProgress: (p) => patch(key, { progress: p }) });
        patch(key, { status: 'done', progress: 1 });
        onUploaded(media);
      } catch (err) {
        patch(key, { status: 'error', error: err instanceof Error ? err.message : 'The upload failed.' });
      }
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) void handle(e.dataTransfer.files);
  }

  return (
    <div className="adm-stack">
      <div
        className={`adm-dropzone${over ? ' adm-dropzone--over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        data-testid="media-dropzone"
      >
        <p>
          <strong>Drag images here</strong> or
        </p>
        <Button variant="secondary" onClick={() => inputRef.current?.click()} aria-describedby={hintId} loading={busy} loadingLabel="Uploading…">
          {label}
        </Button>
        <p id={hintId} className="adm-hint">
          JPG, PNG or WebP, up to 8 MB. Images are resized to 2000px wide and saved as WebP.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          multiple={multiple}
          hidden
          aria-label={label}
          data-testid="media-file-input"
          onChange={(e) => {
            if (e.target.files) void handle(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {queue.length > 0 && (
        <ul className="adm-upload-queue" aria-label="Uploads">
          {queue.map((q) => (
            <li key={q.key} className={`adm-upload-item adm-upload-item--${q.status}`}>
              <span className="adm-upload-name">{q.name}</span>
              {q.status === 'uploading' && (
                <progress max={1} value={q.progress} aria-label={`Uploading ${q.name}`}>
                  {Math.round(q.progress * 100)}%
                </progress>
              )}
              {q.status === 'done' && <span className="adm-upload-status">Uploaded</span>}
              {q.status === 'error' && (
                <span className="adm-error-text" role="alert">
                  {q.error}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
