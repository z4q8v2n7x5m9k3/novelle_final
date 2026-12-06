'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

type ToastAction = { label: string; onClick: () => void };
type ToastItem = { id: number; message: string; tone: 'info' | 'error'; action?: ToastAction };
type ToastApi = { show: (message: string, tone?: 'info' | 'error', action?: ToastAction) => void };

const ToastContext = createContext<ToastApi | null>(null);

/** Toast region: polite live region, auto-dismiss after 5 s (8 s with an action such as Undo), dismissible by button. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);
  const show = useCallback(
    (message: string, tone: 'info' | 'error' = 'info', action?: ToastAction) => {
      const id = nextId.current++;
      setItems((all) => [...all, { id, message, tone, action }]);
      window.setTimeout(() => dismiss(id), action ? 8000 : 5000);
    },
    [dismiss],
  );
  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="adm-toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`adm-toast${t.tone === 'error' ? ' adm-toast--error' : ''}`}>
            <span style={{ flex: 1 }}>{t.message}</span>
            {t.action && (
              <button
                type="button"
                className="adm-toast-action"
                onClick={() => {
                  t.action?.onClick();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
            <button type="button" onClick={() => dismiss(t.id)}>
              Dismiss
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
