'use client';

import { useEffect, useId, useRef } from 'react';
import { Button } from '@/components/admin/ui';

/** 409 on save (B-02, C-02, P5 settings): someone else saved since this editor loaded. */
export function ConflictDialog({ open, subject, onChoose }: { open: boolean; subject: 'post' | 'course' | 'settings'; onChoose: (choice: 'reload' | 'overwrite' | 'keep') => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="adm-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onChoose('keep');
      }}
      data-testid="conflict-dialog"
    >
      <div className="adm-dialog-inner">
        <h2 id={titleId} style={{ fontSize: 22 }}>
          {subject === 'settings' ? 'These settings were' : `This ${subject} was`} updated by someone else — reload or overwrite
        </h2>
        <p className="adm-muted">
          Reload shows their version and discards your unsaved changes. Overwrite replaces their changes with yours.
        </p>
        <div className="adm-dialog-actions">
          <Button variant="ghost" onClick={() => onChoose('keep')}>
            Keep editing
          </Button>
          <Button variant="secondary" onClick={() => onChoose('reload')}>
            Reload
          </Button>
          <Button variant="danger" onClick={() => onChoose('overwrite')}>
            Overwrite
          </Button>
        </div>
      </div>
    </dialog>
  );
}
