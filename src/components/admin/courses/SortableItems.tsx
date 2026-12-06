'use client';

import type { CSSProperties, ReactNode } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Icon } from '@/components/admin/icons';

/**
 * Vertical drag-and-drop list for the course editor repeaters (curriculum, batches, FAQs,
 * trainers). Pointer drag on the handle; keyboard: focus the handle, Space to lift, arrows to
 * move, Space to drop (dnd-kit announces each step). Move up / Move down buttons as well.
 */

export type HandleProps = {
  handle: ReactNode;
  moveUp: () => void;
  moveDown: () => void;
  index: number;
  total: number;
};

export function SortableItems<T extends { key: string }>({
  items,
  onChange,
  label,
  renderItem,
}: {
  items: T[];
  onChange: (next: T[]) => void;
  /** What one item is called, for the handle's accessible name ("module", "batch"…). */
  label: (item: T, index: number) => string;
  renderItem: (item: T, controls: HandleProps) => ReactNode;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = items.findIndex((i) => i.key === e.active.id);
    const to = items.findIndex((i) => i.key === e.over!.id);
    if (from >= 0 && to >= 0) onChange(arrayMove(items, from, to));
  }

  const move = (index: number, delta: -1 | 1) => {
    const to = index + delta;
    if (to >= 0 && to < items.length) onChange(arrayMove(items, index, to));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map((i) => i.key)} strategy={verticalListSortingStrategy}>
        <ol className="adm-repeater">
          {items.map((item, index) => (
            <SortableItem key={item.key} id={item.key} name={label(item, index)} index={index} total={items.length}>
              {(handle) => renderItem(item, { handle, index, total: items.length, moveUp: () => move(index, -1), moveDown: () => move(index, 1) })}
            </SortableItem>
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function SortableItem({ id, name, index, total, children }: { id: string; name: string; index: number; total: number; children: (handle: ReactNode) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition, position: 'relative', zIndex: isDragging ? 3 : undefined };
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      className="adm-drag-handle"
      aria-label={`Reorder ${name}, position ${index + 1} of ${total}. Press space to lift, arrow keys to move, space to drop.`}
      {...attributes}
      {...listeners}
    >
      <Icon name="grip" size={18} strokeWidth={3} />
    </button>
  );
  return (
    <li ref={setNodeRef} style={style} className={`adm-repeater-item${isDragging ? ' adm-repeater-item--dragging' : ''}`}>
      {children(handle)}
    </li>
  );
}

/** Up / down buttons used next to the handle. */
export function MoveButtons({ name, index, total, moveUp, moveDown }: { name: string; index: number; total: number; moveUp: () => void; moveDown: () => void }) {
  return (
    <div className="adm-order-arrows">
      <button type="button" className="adm-icon-btn" onClick={moveUp} disabled={index === 0} aria-label={`Move ${name} up`} title="Move up">
        <Icon name="arrowUp" size={14} />
      </button>
      <button type="button" className="adm-icon-btn" onClick={moveDown} disabled={index === total - 1} aria-label={`Move ${name} down`} title="Move down">
        <Icon name="arrowDown" size={14} />
      </button>
    </div>
  );
}
