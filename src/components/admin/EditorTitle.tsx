'use client';

import { useEffect, useState } from 'react';

const CREATED = 'novelle:record-created';

/**
 * After the first save: shows the record's own address without navigating. Next treats a plain
 * history.replaceState as a navigation (it can reload the page and drop text typed during the
 * save); passing on its own history state makes it leave the call alone.
 */
export function showCreatedAddress(path: string) {
  window.history.replaceState(window.history.state, '', path);
  window.dispatchEvent(new Event(CREATED));
}

/** "New post" becomes "Edit post" after the first save, while the page stays mounted. */
export function NewEditorTitle({ noun }: { noun: 'post' | 'course' }) {
  const [created, setCreated] = useState(false);
  useEffect(() => {
    const on = () => setCreated(true);
    window.addEventListener(CREATED, on);
    return () => window.removeEventListener(CREATED, on);
  }, []);
  return <>{created ? `Edit ${noun}` : `New ${noun}`}</>;
}
