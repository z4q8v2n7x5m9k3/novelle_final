'use client';

import './globals.css';
import ErrorPanel from '@/components/ErrorPanel';

/** Last resort, when the root layout itself fails (A-11): replaces the whole document. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body className="loaded">
        <title>Something went wrong | Al Novelle</title>
        <ErrorPanel onRetry={reset} />
      </body>
    </html>
  );
}
