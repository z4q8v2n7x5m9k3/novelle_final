import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export type FieldProps = {
  label: string;
  hint?: ReactNode;
  error?: string | null;
};

export type InputProps = InputHTMLAttributes<HTMLInputElement> & FieldProps & { addon?: ReactNode };

/** Labelled text input. Hint and error are linked with aria-describedby. */
export function Input({ label, hint, error, addon, id, className, ...rest }: InputProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const input = (
    <input
      id={inputId}
      className={['adm-input', className].filter(Boolean).join(' ')}
      aria-invalid={error ? true : undefined}
      aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
      {...rest}
    />
  );
  return (
    <div className="adm-field">
      <label className="adm-label" htmlFor={inputId}>
        {label}
      </label>
      {addon ? (
        <div className="adm-input-group">
          {input}
          <span className="adm-input-addon">{addon}</span>
        </div>
      ) : (
        input
      )}
      {hint && (
        <p id={hintId} className="adm-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="adm-error-text">
          {error}
        </p>
      )}
    </div>
  );
}
