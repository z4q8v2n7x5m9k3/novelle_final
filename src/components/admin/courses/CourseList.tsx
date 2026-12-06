'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type CSSProperties } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Badge, Button, ButtonLink, ConfirmDialog, EmptyState, useToast } from '@/components/admin/ui';
import { Icon } from '@/components/admin/icons';
import { formatDateTime } from '@/lib/admin/format';
import { formatBatchDate } from '@/lib/courses/batches';

/**
 * /admin/courses (C-03, C-04, C-10, C-11): published meter, search and filters, drag-and-drop
 * reorder (pointer and keyboard via dnd-kit, plus Move up / Move down buttons), row actions.
 * The whole order is saved in one call (reorder_courses), so it is all-or-nothing.
 */

export type CourseRow = {
  id: string;
  title: string;
  slug: string;
  category: string | null;
  status: 'draft' | 'published';
  sort_order: number;
  updated_at: string;
  updatedBy: string | null;
  nextBatch: string | null;
};

type Props = { initialRows: CourseRow[]; publishedCount: number; max: number; categories: string[]; limitMessage: string };

export function CourseList({ initialRows, publishedCount, max, categories, limitMessage }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [rows, setRows] = useState(initialRows);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'' | 'draft' | 'published'>('');
  const [category, setCategory] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CourseRow | null>(null);
  const [announce, setAnnounce] = useState('');

  const filtered = Boolean(q.trim() || status || category);
  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!needle || r.title.toLowerCase().includes(needle) || r.slug.includes(needle)) &&
        (!status || r.status === status) &&
        (!category || r.category === category),
    );
  }, [rows, q, status, category]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  async function saveOrder(next: CourseRow[], previous: CourseRow[], moved: CourseRow) {
    setRows(next);
    setSavingOrder(true);
    const res = await fetch('/api/admin/courses/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: next.map((r) => r.id) }),
    });
    setSavingOrder(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setRows(previous);
      toast.show(data.error ?? 'The new order could not be saved.', 'error');
      return;
    }
    const pos = next.findIndex((r) => r.id === moved.id) + 1;
    setAnnounce(`${moved.title} moved to position ${pos} of ${next.length}. Order saved.`);
    toast.show('Order saved.');
    router.refresh();
  }

  function move(row: CourseRow, delta: -1 | 1) {
    const from = rows.findIndex((r) => r.id === row.id);
    const to = from + delta;
    if (to < 0 || to >= rows.length) return;
    void saveOrder(arrayMove(rows, from, to), rows, row);
  }

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = rows.findIndex((r) => r.id === e.active.id);
    const to = rows.findIndex((r) => r.id === e.over!.id);
    if (from < 0 || to < 0) return;
    void saveOrder(arrayMove(rows, from, to), rows, rows[from]);
  }

  async function setRowStatus(row: CourseRow, next: 'draft' | 'published') {
    setBusy(row.id);
    const res = await fetch(`/api/admin/courses/${row.id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next, expected_updated_at: row.updated_at }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      toast.show(data.code === 'COURSE_LIMIT' ? limitMessage : (data.error ?? 'The change could not be saved.'), 'error');
      return;
    }
    toast.show(next === 'published' ? `Published "${row.title}".` : `"${row.title}" is now a draft and hidden from the site.`);
    router.refresh();
  }

  async function duplicate(row: CourseRow) {
    setBusy(row.id);
    const res = await fetch(`/api/admin/courses/${row.id}/duplicate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      toast.show(data.error ?? 'The course could not be duplicated.', 'error');
      return;
    }
    toast.show('Copy created as a draft.');
    router.push(`/admin/courses/${data.course.id}`);
  }

  async function remove() {
    if (!pendingDelete) return;
    const row = pendingDelete;
    setBusy(row.id);
    const res = await fetch(`/api/admin/courses/${row.id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
    setBusy(null);
    setPendingDelete(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.show(data.error ?? 'The course could not be deleted.', 'error');
      return;
    }
    setRows((all) => all.filter((r) => r.id !== row.id));
    toast.show(`Deleted "${row.title}".`);
    router.refresh();
  }

  const tone = publishedCount >= max ? 'full' : publishedCount >= max - 2 ? 'near' : 'ok';

  return (
    <div className="adm-stack">
      <div className={`adm-course-meter adm-course-meter--${tone}`} data-testid="course-meter" role="status">
        <div className="adm-course-meter-head">
          <strong>
            {publishedCount} of {max} published
          </strong>
          <span className="adm-muted">{max - publishedCount > 0 ? `${max - publishedCount} ${max - publishedCount === 1 ? 'slot' : 'slots'} left` : 'No slots left'}</span>
        </div>
        <div className="adm-course-meter-track" aria-hidden="true">
          <span style={{ width: `${Math.min(100, (publishedCount / max) * 100)}%` }} />
        </div>
        {tone === 'full' && (
          <p className="adm-course-meter-note">
            The site shows at most {max} courses. To publish another, unpublish one first: drafts stay saved and can be published again later.
          </p>
        )}
        {tone === 'near' && <p className="adm-course-meter-note">You are close to the {max}-course limit.</p>}
      </div>

      <div className="adm-filters" role="search" aria-label="Filter courses">
        <div className="adm-field">
          <label className="adm-label" htmlFor="c-q">
            Search
          </label>
          <input id="c-q" className="adm-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or slug" />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="c-status">
            Status
          </label>
          <select id="c-status" className="adm-select" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="">All</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="c-category">
            Category
          </label>
          <select id="c-category" className="adm-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        {filtered && (
          <div className="adm-row">
            <Button
              variant="ghost"
              onClick={() => {
                setQ('');
                setStatus('');
                setCategory('');
              }}
            >
              Clear
            </Button>
          </div>
        )}
      </div>

      <p className="adm-muted" aria-live="polite">
        {visible.length} {visible.length === 1 ? 'course' : 'courses'}
        {filtered ? ' match. Clear the filters to change the order.' : savingOrder ? ' · saving order…' : ' · drag the handle, or use the arrows, to change the order on the site.'}
      </p>
      <p className="adm-sr-only" aria-live="assertive">
        {announce}
      </p>

      {visible.length === 0 ? (
        <EmptyState
          title={filtered ? 'No courses match these filters' : 'No courses yet'}
          action={filtered ? undefined : <ButtonLink href="/admin/courses/new">Add the first course</ButtonLink>}
        />
      ) : (
        <div className="adm-table-wrap">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <table className="adm-table" data-testid="course-table">
              <caption className="adm-sr-only">Courses in listing order</caption>
              <thead>
                <tr>
                  <th scope="col">
                    <span className="adm-sr-only">Order</span>
                  </th>
                  <th scope="col" className="adm-col-title">
                    Title
                  </th>
                  <th scope="col">Category</th>
                  <th scope="col">Status</th>
                  <th scope="col">Next batch</th>
                  <th scope="col">Last updated</th>
                  <th scope="col">
                    <span className="adm-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <SortableContext items={visible.map((r) => r.id)} strategy={verticalListSortingStrategy} disabled={filtered || savingOrder}>
                <tbody>
                  {visible.map((row) => (
                    <SortableRow
                      key={row.id}
                      row={row}
                      index={rows.findIndex((r) => r.id === row.id)}
                      total={rows.length}
                      reorderDisabled={filtered || savingOrder}
                      busy={busy === row.id}
                      onMove={move}
                      onStatus={setRowStatus}
                      onDuplicate={duplicate}
                      onDelete={setPendingDelete}
                    />
                  ))}
                </tbody>
              </SortableContext>
            </table>
          </DndContext>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete "${pendingDelete?.title ?? ''}"?`}
        confirmLabel="Delete course"
        busy={pendingDelete !== null && busy === pendingDelete.id}
        onConfirm={() => void remove()}
        onCancel={() => setPendingDelete(null)}
      >
        {pendingDelete?.status === 'published' ? 'It is live now: its page will return "not found" and it leaves the course list, homepage and sitemap. ' : ''}
        Its curriculum, batches and FAQs are deleted with it. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}

function SortableRow({
  row,
  index,
  total,
  reorderDisabled,
  busy,
  onMove,
  onStatus,
  onDuplicate,
  onDelete,
}: {
  row: CourseRow;
  index: number;
  total: number;
  reorderDisabled: boolean;
  busy: boolean;
  onMove: (row: CourseRow, delta: -1 | 1) => void;
  onStatus: (row: CourseRow, next: 'draft' | 'published') => void;
  onDuplicate: (row: CourseRow) => void;
  onDelete: (row: CourseRow) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: row.id, disabled: reorderDisabled });
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition, position: 'relative', zIndex: isDragging ? 2 : undefined };
  return (
    <tr ref={setNodeRef} style={style} className={isDragging ? 'adm-row-dragging' : undefined} data-testid="course-row" data-slug={row.slug}>
      <td>
        <div className="adm-order-cell">
          <button
            type="button"
            ref={setActivatorNodeRef}
            className="adm-drag-handle"
            aria-label={`Reorder ${row.title}. Position ${index + 1} of ${total}. Press space to lift, arrow keys to move, space to drop.`}
            disabled={reorderDisabled}
            {...attributes}
            {...listeners}
          >
            <Icon name="grip" size={18} strokeWidth={3} />
          </button>
          <div className="adm-order-arrows">
            <button type="button" className="adm-icon-btn" onClick={() => onMove(row, -1)} disabled={reorderDisabled || index === 0} aria-label={`Move ${row.title} up`} title="Move up">
              <Icon name="arrowUp" size={14} />
            </button>
            <button type="button" className="adm-icon-btn" onClick={() => onMove(row, 1)} disabled={reorderDisabled || index === total - 1} aria-label={`Move ${row.title} down`} title="Move down">
              <Icon name="arrowDown" size={14} />
            </button>
          </div>
        </div>
      </td>
      <td className="adm-col-title">
        <Link href={`/admin/courses/${row.id}`} className="adm-strong-link">
          {row.title}
        </Link>
        <div className="adm-muted adm-small">/courses/{row.slug}</div>
      </td>
      <td>{row.category ?? <span className="adm-muted">—</span>}</td>
      <td>{row.status === 'published' ? <Badge tone="success">Published</Badge> : <Badge>Draft</Badge>}</td>
      <td>{row.nextBatch ? formatBatchDate(row.nextBatch, 'short') : <span className="adm-muted">None</span>}</td>
      <td>
        <div className="adm-stack-tight">
          <span>{formatDateTime(row.updated_at)}</span>
          {row.updatedBy && <span className="adm-muted adm-small">by {row.updatedBy}</span>}
        </div>
      </td>
      <td>
        <div className="adm-row adm-row--tight">
          <ButtonLink size="sm" variant="secondary" href={`/admin/courses/${row.id}`}>
            Edit
          </ButtonLink>
          {row.status === 'published' ? (
            <a className="adm-btn adm-btn--ghost adm-btn--sm adm-btn--icon" href={`/courses/${row.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`View ${row.title} live`} title="View live">
              <Icon name="external" size={16} />
            </a>
          ) : (
            <a className="adm-btn adm-btn--ghost adm-btn--sm adm-btn--icon" href={`/api/admin/preview?type=course&id=${row.id}`} target="_blank" rel="noopener noreferrer" aria-label={`Preview ${row.title}`} title="Preview">
              <Icon name="eye" size={16} />
            </a>
          )}
          <Button size="sm" variant="ghost" loading={busy} onClick={() => onStatus(row, row.status === 'published' ? 'draft' : 'published')}>
            {row.status === 'published' ? 'Unpublish' : 'Publish'}
          </Button>
          <Button size="sm" variant="ghost" className="adm-btn--icon" onClick={() => onDuplicate(row)} disabled={busy} aria-label={`Duplicate ${row.title}`} title="Duplicate as draft">
            <Icon name="copy" size={16} />
          </Button>
          <Button size="sm" variant="ghost" className="adm-btn--icon adm-btn--danger-ghost" onClick={() => onDelete(row)} disabled={busy} aria-label={`Delete ${row.title}`} title="Delete">
            <Icon name="trash" size={16} />
          </Button>
        </div>
      </td>
    </tr>
  );
}
