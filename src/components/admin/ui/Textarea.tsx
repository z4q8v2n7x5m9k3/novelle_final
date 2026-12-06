import { useId, type TextareaHTMLAttributes } from 'react';
import type { FieldProps } from './Input';

export function Textarea({ label, hint, error, id, className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  return (
    <div className="adm-field">
      <label className="adm-label" htmlFor={fieldId}>
        {label}
      </label>
      <textarea
        id={fieldId}
        className={['adm-textarea', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
        {...rest}
      />
      {hint && <p id={hintId} className="adm-hint">{hint}</p>}
      {error && <p id={errorId} className="adm-error-text">{error}</p>}
    </div>
  );
}
