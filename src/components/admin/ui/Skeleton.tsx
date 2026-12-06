export function Skeleton({ width = '100%', height = 16, label = 'Loading' }: { width?: number | string; height?: number | string; label?: string }) {
  return <span className="adm-skeleton" role="status" aria-label={label} style={{ display: 'block', width, height }} />;
}
