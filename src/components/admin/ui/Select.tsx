import { useId, type SelectHTMLAttributes } from 'react';
import type { FieldProps } from './Input';

export type SelectOption = { value: string; label: string };

export function Select({
  label,
  hint,
  error,
  options,
  id,
  className,
  hideLabel = false,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & FieldProps & { options: SelectOption[]; hideLabel?: boolean }) {
  const auto = useId();
  const fieldId = id ?? auto;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  return (
    <div className="adm-field">
      <label className={hideLabel ? 'adm-sr-only' : 'adm-label'} htmlFor={fieldId}>
        {label}
      </label>
      <select
        id={fieldId}
        className={['adm-select', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <p id={hintId} className="adm-hint">{hint}</p>}
      {error && <p id={errorId} className="adm-error-text">{error}</p>}
    </div>
  );
}
