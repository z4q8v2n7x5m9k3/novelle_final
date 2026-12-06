'use client';

/** Accessible on/off switch (role="switch", Space/Enter toggle via native button). */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className="adm-switch"
      onClick={() => onChange(!checked)}
    >
      <span className="adm-switch-track" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
