import type { ReactNode } from 'react';

export function Card({
  title,
  titleAs: Heading = 'h2',
  children,
  className,
  labelledBy,
}: {
  title?: ReactNode;
  titleAs?: 'h2' | 'h3';
  children: ReactNode;
  className?: string;
  labelledBy?: string;
}) {
  return (
    <section className={['adm-card', className].filter(Boolean).join(' ')} aria-labelledby={labelledBy}>
      {title && (
        <Heading className="adm-card-title" id={labelledBy}>
          {title}
        </Heading>
      )}
      {children}
    </section>
  );
}
