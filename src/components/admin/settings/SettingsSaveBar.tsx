'use client';

import { Alert, Button } from '@/components/admin/ui';

/** Sticky save row for the settings editors. */
export function SettingsSaveBar({ dirty, saving, onSave, formError, changed }: { dirty: boolean; saving: boolean; onSave: () => void; formError: string | null; changed: number }) {
  return (
    <div className="adm-stack-tight adm-settings-save" data-testid="settings-save-bar">
      {formError && (
        <Alert
          tone="error"
          action={
            <Button variant="secondary" size="sm" onClick={onSave} loading={saving} loadingLabel="Saving…" data-testid="save-retry">
              Try again
            </Button>
          }
        >
          {formError}
        </Alert>
      )}
      <div className="adm-row">
        <Button onClick={onSave} disabled={!dirty} loading={saving} loadingLabel="Saving…" data-testid="settings-save">
          Save changes
        </Button>
        <span className="adm-muted adm-small" role="status">
          {saving ? 'Saving…' : dirty ? `${changed} section${changed === 1 ? '' : 's'} with unsaved changes` : 'All changes saved'}
        </span>
      </div>
    </div>
  );
}
