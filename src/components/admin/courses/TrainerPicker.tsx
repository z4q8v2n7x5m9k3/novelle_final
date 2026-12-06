'use client';

import Image from 'next/image';
import { useId, useState } from 'react';
import { Button } from '@/components/admin/ui';
import { TrainerForm, type TrainerItem } from '@/components/admin/trainers/TrainerForm';
import { MoveButtons, SortableItems } from './SortableItems';

/** Trainers on a course (C-05): pick existing, order them (shown in this order), or create inline. */
export function TrainerPicker({
  trainers,
  selected,
  onChange,
  onCreated,
  error,
}: {
  trainers: TrainerItem[];
  selected: string[];
  onChange: (ids: string[]) => void;
  onCreated: (t: TrainerItem) => void;
  error?: string | null;
}) {
  const selectId = useId();
  const [creating, setCreating] = useState(false);
  const byId = new Map(trainers.map((t) => [t.id, t]));
  const available = trainers.filter((t) => !selected.includes(t.id));
  const items = selected.map((id) => ({ key: id, trainer: byId.get(id) })).filter((i): i is { key: string; trainer: TrainerItem } => Boolean(i.trainer));

  return (
    <div className="adm-stack">
      {items.length === 0 ? (
        <p className="adm-hint">No trainers on this course yet. The trainers section is hidden on the public page until you add one.</p>
      ) : (
        <SortableItems
          items={items}
          onChange={(next) => onChange(next.map((i) => i.key))}
          label={(i) => i.trainer.name}
          renderItem={(i, c) => (
            <div className="adm-repeater-row">
              {c.handle}
              <MoveButtons name={i.trainer.name} index={c.index} total={c.total} moveUp={c.moveUp} moveDown={c.moveDown} />
              {i.trainer.photo_url ? (
                <Image src={i.trainer.photo_url} alt="" width={32} height={32} className="adm-avatar adm-avatar--sm" />
              ) : (
                <span className="adm-avatar adm-avatar--sm adm-avatar--empty" aria-hidden="true">
                  {i.trainer.name.charAt(0)}
                </span>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{i.trainer.name}</strong>
                {i.trainer.credentials && <div className="adm-muted adm-small">{i.trainer.credentials}</div>}
              </div>
              <Button size="sm" variant="ghost" onClick={() => onChange(selected.filter((id) => id !== i.key))} aria-label={`Remove ${i.trainer.name} from this course`}>
                Remove
              </Button>
            </div>
          )}
        />
      )}
      <div className="adm-row" style={{ alignItems: 'flex-end' }}>
        <div className="adm-field" style={{ flex: 1, minWidth: 200 }}>
          <label className="adm-label" htmlFor={selectId}>
            Add a trainer
          </label>
          <select
            id={selectId}
            className="adm-select"
            value=""
            disabled={available.length === 0}
            onChange={(e) => e.target.value && onChange([...selected, e.target.value])}
          >
            <option value="">{available.length === 0 ? (trainers.length === 0 ? 'No trainers yet' : 'All trainers added') : 'Choose…'}</option>
            {available.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        {!creating && (
          <Button variant="secondary" onClick={() => setCreating(true)}>
            New trainer
          </Button>
        )}
      </div>
      {error && <p className="adm-error-text">{error}</p>}
      {creating && (
        <div className="adm-inline-panel" data-testid="inline-trainer">
          <h3 className="adm-card-title">New trainer</h3>
          <TrainerForm
            compact
            editing={null}
            onCancel={() => setCreating(false)}
            onSaved={(t) => {
              onCreated(t);
              onChange([...selected, t.id]);
              setCreating(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
