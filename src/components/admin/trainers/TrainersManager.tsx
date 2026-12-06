'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { Button, Card, ConfirmDialog, EmptyState, Table, useToast } from '@/components/admin/ui';
import { TrainerForm, type TrainerItem } from './TrainerForm';

/** /admin/trainers (C-05): add, edit, delete. Deleting detaches the trainer from its courses. */
export function TrainersManager({ initialItems }: { initialItems: TrainerItem[] }) {
  const toast = useToast();
  const [items, setItems] = useState(initialItems);
  const [editing, setEditing] = useState<TrainerItem | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<TrainerItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  function startEdit(item: TrainerItem | null) {
    setEditing(item);
    setFormKey((k) => k + 1);
    if (item) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const res = await fetch(`/api/admin/trainers/${pendingDelete.id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
    setDeleting(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.show(data.error ?? 'The trainer could not be deleted.', 'error');
    } else {
      setItems((all) => all.filter((i) => i.id !== pendingDelete.id));
      if (editing?.id === pendingDelete.id) startEdit(null);
      toast.show(`Deleted ${pendingDelete.name}.`);
    }
    setPendingDelete(null);
  }

  return (
    <div className="adm-stack">
      <Card title={editing ? `Edit ${editing.name}` : 'Add trainer'}>
        <TrainerForm
          key={formKey}
          editing={editing}
          onCancel={editing ? () => startEdit(null) : undefined}
          onSaved={(item, created) => {
            setItems((all) => (created ? [...all, item] : all.map((i) => (i.id === item.id ? item : i))).sort((a, b) => a.name.localeCompare(b.name)));
            toast.show(created ? `Added ${item.name}.` : `Saved ${item.name}.`);
            if (!created) startEdit(null);
          }}
        />
      </Card>

      <Table
        caption="All trainers"
        rows={items}
        rowKey={(i) => i.id}
        empty={<EmptyState title="No trainers yet" description="Add the first trainer above, then pick trainers on each course." />}
        columns={[
          {
            key: 'photo',
            header: 'Photo',
            srOnlyHeader: true,
            cell: (i) =>
              i.photo_url ? (
                <Image src={i.photo_url} alt={i.photo_alt ?? ''} width={40} height={40} className="adm-avatar" />
              ) : (
                <span className="adm-avatar adm-avatar--empty" aria-hidden="true">
                  {i.name.charAt(0)}
                </span>
              ),
          },
          {
            key: 'name',
            header: 'Name',
            cell: (i) => (
              <div>
                <strong>{i.name}</strong>
                {i.credentials && <div className="adm-muted">{i.credentials}</div>}
              </div>
            ),
          },
          { key: 'courses', header: 'Courses', cell: (i) => i.courses.length },
          {
            key: 'actions',
            header: 'Actions',
            srOnlyHeader: true,
            cell: (i) => (
              <div className="adm-row">
                <Button size="sm" variant="secondary" onClick={() => startEdit(i)} aria-label={`Edit ${i.name}`}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPendingDelete(i)} aria-label={`Delete ${i.name}`}>
                  Delete
                </Button>
              </div>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete ${pendingDelete?.name ?? ''}?`}
        confirmLabel="Delete trainer"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      >
        {pendingDelete && pendingDelete.courses.length > 0 ? (
          <div data-testid="trainer-delete-courses">
            <p>
              {pendingDelete.name} will be removed from {pendingDelete.courses.length === 1 ? 'this course' : `these ${pendingDelete.courses.length} courses`}. The courses themselves are kept.
            </p>
            <ul>
              {pendingDelete.courses.map((c) => (
                <li key={c.id}>
                  <Link href={`/admin/courses/${c.id}`}>{c.title}</Link> {c.status === 'published' ? '' : '(draft)'}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p data-testid="trainer-delete-courses">No course uses this trainer.</p>
        )}
      </ConfirmDialog>
    </div>
  );
}
