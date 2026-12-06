'use client';

import { useId, useState } from 'react';

/**
 * Accordion for the curriculum and FAQs on a course page (C-06, C-07). Buttons with
 * aria-expanded / aria-controls; the first item starts open. Content is sanitised HTML from the
 * server (sanitised again at render).
 */
export function CourseAccordion({ items, numbered = false, testId }: { items: { title: string; html: string }[]; numbered?: boolean; testId?: string }) {
  const base = useId();
  const [open, setOpen] = useState<Set<number>>(() => new Set(items.length > 0 ? [0] : []));
  const toggle = (i: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <div className="cp-accordion" data-testid={testId}>
      {items.map((item, i) => {
        const expanded = open.has(i);
        const btnId = `${base}-b${i}`;
        const panelId = `${base}-p${i}`;
        return (
          <div key={i} className={`cp-acc-item${expanded ? ' cp-acc-item--open' : ''}`}>
            <h3 className="cp-acc-heading">
              <button type="button" id={btnId} className="cp-acc-button" aria-expanded={expanded} aria-controls={panelId} onClick={() => toggle(i)}>
                {numbered && <span className="cp-acc-num">{String(i + 1).padStart(2, '0')}</span>}
                <span className="cp-acc-title">{item.title}</span>
                <span className="cp-acc-icon" aria-hidden="true" />
              </button>
            </h3>
            <div id={panelId} role="region" aria-labelledby={btnId} className="cp-acc-panel" hidden={!expanded}>
              {item.html && <div className="article-body cp-acc-body" dangerouslySetInnerHTML={{ __html: item.html }} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}
