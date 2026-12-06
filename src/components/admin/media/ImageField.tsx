'use client';

import Image from 'next/image';
import { useState } from 'react';
import { Button } from '@/components/admin/ui';
import { MediaPicker, type PickedImage } from './MediaPicker';

export type ImageValue = { url: string; alt: string } | null;

/** One image field (featured image, author photo…): preview, choose/replace, remove. */
export function ImageField({
  label,
  value,
  onChange,
  error,
  removable = true,
}: {
  label: string;
  value: ImageValue;
  onChange: (value: ImageValue, picked?: PickedImage) => void;
  error?: string | null;
  /** False for required images (replace only). */
  removable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="adm-field">
      <span className="adm-label">{label}</span>
      {value ? (
        <div className="adm-image-field">
          <Image src={value.url} alt={value.alt} width={320} height={200} sizes="320px" className="adm-media-preview" />
          <p className="adm-hint">Alt: {value.alt || <strong className="adm-error-text">missing</strong>}</p>
        </div>
      ) : (
        <p className="adm-hint">No image selected.</p>
      )}
      <div className="adm-row">
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          {value ? 'Replace image' : 'Choose image'}
        </Button>
        {value && removable && (
          <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
            Remove
          </Button>
        )}
      </div>
      {error && <p className="adm-error-text">{error}</p>}
      <MediaPicker
        open={open}
        title={label}
        onClose={() => setOpen(false)}
        onSelect={(img) => onChange({ url: img.url, alt: img.alt }, img)}
      />
    </div>
  );
}
