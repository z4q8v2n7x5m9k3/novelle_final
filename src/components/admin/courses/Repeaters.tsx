'use client';

import { Badge, Button, Input, Textarea } from '@/components/admin/ui';
import { Icon } from '@/components/admin/icons';
import { RichTextEditor } from '@/components/admin/blog/RichTextEditor';
import { dubaiToday, formatBatchRange, isPastBatch } from '@/lib/courses/batches';
import { MoveButtons, SortableItems } from './SortableItems';

/**
 * Course editor repeaters (C-04 batches, C-06 curriculum, C-07 FAQs). Items carry a stable
 * client `key` (React + drag-and-drop identity); array order is the saved position. Removing an
 * item is undoable from the toast. Rich text editors mount only while an item is expanded.
 */

export type ModuleItem = { key: string; title: string; description_html: string; open: boolean };
export type FaqItem = { key: string; question: string; answer_html: string; open: boolean };
export type BatchItem = { key: string; label: string; start_date: string; end_date: string; schedule_note: string };

type Common<T> = {
  items: T[];
  onChange: (next: T[]) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onNormalized: (key: string, html: string, original: string) => void;
  errors: Record<string, string>;
  idBase: string;
};

function Empty({ text, action, onAdd }: { text: string; action: string; onAdd: () => void }) {
  return (
    <div className="adm-repeater-empty">
      <p>{text}</p>
      <Button size="sm" variant="secondary" onClick={onAdd}>
        <Icon name="plus" size={14} />
        {action}
      </Button>
    </div>
  );
}

function update<T extends { key: string }>(items: T[], key: string, patch: Partial<T>): T[] {
  return items.map((i) => (i.key === key ? { ...i, ...patch } : i));
}

export function CurriculumEditor({ items, onChange, onAdd, onRemove, onNormalized, errors, idBase }: Common<ModuleItem>) {
  return (
    <div className="adm-stack" data-testid="curriculum-editor">
      {items.length === 0 ? (
        <Empty text="No modules yet. The curriculum section is hidden on the public page until you add one." action="Add module" onAdd={onAdd} />
      ) : (
        <>
          <SortableItems
            items={items}
            onChange={onChange}
            label={(m, i) => `module ${i + 1}${m.title ? `, ${m.title}` : ''}`}
            renderItem={(m, c) => {
              const titleErr = errors[`modules.${c.index}.title`];
              const descErr = errors[`modules.${c.index}.description_html`];
              const name = `module ${c.index + 1}`;
              return (
                <>
                  <div className="adm-repeater-row">
                    {c.handle}
                    <MoveButtons name={name} index={c.index} total={c.total} moveUp={c.moveUp} moveDown={c.moveDown} />
                    <button
                      type="button"
                      className="adm-repeater-title"
                      aria-expanded={m.open}
                      aria-controls={`${idBase}-m-${m.key}`}
                      onClick={() => onChange(update(items, m.key, { open: !m.open }))}
                    >
                      <span className="adm-repeater-num">{c.index + 1}</span>
                      <span>{m.title || <span className="adm-muted">Untitled module</span>}</span>
                      {(titleErr || descErr) && <Badge tone="danger">Fix</Badge>}
                      <Icon name="chevronDown" size={16} style={{ marginLeft: 'auto' }} />
                    </button>
                    <Button size="sm" variant="ghost" className="adm-btn--icon adm-btn--danger-ghost" onClick={() => onRemove(c.index)} aria-label={`Remove ${name}`} title="Remove">
                      <Icon name="trash" size={16} />
                    </Button>
                  </div>
                  {m.open && (
                    <div className="adm-repeater-body" id={`${idBase}-m-${m.key}`}>
                      <Input label="Module title" required value={m.title} maxLength={200} error={titleErr} onChange={(e) => onChange(update(items, m.key, { title: e.target.value }))} />
                      <div className="adm-field">
                        <span className="adm-label">Description</span>
                        <RichTextEditor
                          id={`${idBase}-md-${m.key}`}
                          variant="light"
                          label={`Description of ${name}`}
                          value={m.description_html}
                          invalid={Boolean(descErr)}
                          onChange={(html) => onChange(update(items, m.key, { description_html: html }))}
                          onReady={(html) => onNormalized(m.key, html, m.description_html)}
                        />
                        {descErr && <p className="adm-error-text">{descErr}</p>}
                      </div>
                    </div>
                  )}
                </>
              );
            }}
          />
          <div className="adm-row">
            <Button size="sm" variant="secondary" onClick={onAdd}>
              <Icon name="plus" size={14} />
              Add module
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onChange(items.map((i) => ({ ...i, open: !items.every((x) => x.open) })))}>
              {items.every((x) => x.open) ? 'Collapse all' : 'Expand all'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export function FaqEditor({ items, onChange, onAdd, onRemove, onNormalized, errors, idBase }: Common<FaqItem>) {
  return (
    <div className="adm-stack" data-testid="faq-editor">
      {items.length === 0 ? (
        <Empty text="No FAQs yet. The FAQ section (and its search markup) appears only when there is at least one." action="Add question" onAdd={onAdd} />
      ) : (
        <>
          <SortableItems
            items={items}
            onChange={onChange}
            label={(f, i) => `question ${i + 1}${f.question ? `, ${f.question}` : ''}`}
            renderItem={(f, c) => {
              const qErr = errors[`faqs.${c.index}.question`];
              const aErr = errors[`faqs.${c.index}.answer_html`];
              const name = `question ${c.index + 1}`;
              return (
                <>
                  <div className="adm-repeater-row">
                    {c.handle}
                    <MoveButtons name={name} index={c.index} total={c.total} moveUp={c.moveUp} moveDown={c.moveDown} />
                    <button
                      type="button"
                      className="adm-repeater-title"
                      aria-expanded={f.open}
                      aria-controls={`${idBase}-f-${f.key}`}
                      onClick={() => onChange(update(items, f.key, { open: !f.open }))}
                    >
                      <span className="adm-repeater-num">{c.index + 1}</span>
                      <span>{f.question || <span className="adm-muted">New question</span>}</span>
                      {(qErr || aErr) && <Badge tone="danger">Fix</Badge>}
                      <Icon name="chevronDown" size={16} style={{ marginLeft: 'auto' }} />
                    </button>
                    <Button size="sm" variant="ghost" className="adm-btn--icon adm-btn--danger-ghost" onClick={() => onRemove(c.index)} aria-label={`Remove ${name}`} title="Remove">
                      <Icon name="trash" size={16} />
                    </Button>
                  </div>
                  {f.open && (
                    <div className="adm-repeater-body" id={`${idBase}-f-${f.key}`}>
                      <Input label="Question" required value={f.question} maxLength={300} error={qErr} onChange={(e) => onChange(update(items, f.key, { question: e.target.value }))} />
                      <div className="adm-field">
                        <span className="adm-label">Answer</span>
                        <RichTextEditor
                          id={`${idBase}-fa-${f.key}`}
                          variant="light"
                          label={`Answer to ${name}`}
                          value={f.answer_html}
                          invalid={Boolean(aErr)}
                          onChange={(html) => onChange(update(items, f.key, { answer_html: html }))}
                          onReady={(html) => onNormalized(f.key, html, f.answer_html)}
                        />
                        {aErr && <p className="adm-error-text">{aErr}</p>}
                      </div>
                    </div>
                  )}
                </>
              );
            }}
          />
          <Button size="sm" variant="secondary" onClick={onAdd}>
            <Icon name="plus" size={14} />
            Add question
          </Button>
        </>
      )}
    </div>
  );
}

export function BatchEditor({ items, onChange, onAdd, onRemove, errors }: Omit<Common<BatchItem>, 'onNormalized' | 'idBase'>) {
  const today = dubaiToday();
  return (
    <div className="adm-stack" data-testid="batch-editor">
      <p className="adm-hint">Dates are calendar days in Abu Dhabi (GST). Finished batches are flagged here and hidden on the website automatically.</p>
      {items.length === 0 ? (
        <Empty text='No batches yet. The course page will say "Contact us for the next intake".' action="Add batch" onAdd={onAdd} />
      ) : (
        <>
          <SortableItems
            items={items}
            onChange={onChange}
            label={(b, i) => `batch ${i + 1}${b.label ? `, ${b.label}` : ''}`}
            renderItem={(b, c) => {
              const err = (f: string) => errors[`batches.${c.index}.${f}`];
              const past = Boolean(b.start_date) && isPastBatch({ start_date: b.start_date, end_date: b.end_date || null }, today);
              const name = `batch ${c.index + 1}`;
              return (
                <>
                  <div className="adm-repeater-row">
                    {c.handle}
                    <MoveButtons name={name} index={c.index} total={c.total} moveUp={c.moveUp} moveDown={c.moveDown} />
                    <span className="adm-repeater-title" style={{ cursor: 'default' }}>
                      <span>{b.label || <span className="adm-muted">New batch</span>}</span>
                      {b.start_date && <span className="adm-muted adm-small">{formatBatchRange({ start_date: b.start_date, end_date: b.end_date || null }, 'short')}</span>}
                      {past && (
                        <span data-testid="batch-past">
                          <Badge tone="danger">Past</Badge>
                        </span>
                      )}
                    </span>
                    <Button size="sm" variant="ghost" className="adm-btn--icon adm-btn--danger-ghost" onClick={() => onRemove(c.index)} aria-label={`Remove ${name}`} title="Remove">
                      <Icon name="trash" size={16} />
                    </Button>
                  </div>
                  <div className="adm-repeater-body">
                    <div className="adm-date-grid">
                      <Input label="Label" required value={b.label} maxLength={120} placeholder="e.g. March 2027 intake" error={err('label')} onChange={(e) => onChange(update(items, b.key, { label: e.target.value }))} />
                      <Input label="Start date" type="date" required value={b.start_date} error={err('start_date')} onChange={(e) => onChange(update(items, b.key, { start_date: e.target.value }))} />
                      <Input
                        label="End date (optional)"
                        type="date"
                        value={b.end_date}
                        min={b.start_date || undefined}
                        error={err('end_date')}
                        onChange={(e) => onChange(update(items, b.key, { end_date: e.target.value }))}
                      />
                    </div>
                    <Textarea label="Note (optional)" rows={2} maxLength={500} value={b.schedule_note} placeholder="e.g. Weekends, 10:00–16:00" error={err('schedule_note')} onChange={(e) => onChange(update(items, b.key, { schedule_note: e.target.value }))} />
                  </div>
                </>
              );
            }}
          />
          <div className="adm-row">
            <Button size="sm" variant="secondary" onClick={onAdd}>
              <Icon name="plus" size={14} />
              Add batch
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onChange([...items].sort((a, b) => (a.start_date || '9999').localeCompare(b.start_date || '9999')))}
            >
              Sort by start date
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
