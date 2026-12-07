'use client';

import ErrorPanel from '@/components/ErrorPanel';

/** Any page that fails to render (A-11). Never shows the error itself: no messages, stack or digest. */
export default function PageError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorPanel onRetry={reset} />;
}
