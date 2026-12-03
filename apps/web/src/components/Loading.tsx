/**
 * What a page shows while its data is on the way: a short line whose stations
 * light up one after the other, centred in the space the content will take,
 * so that the wait reads as progress rather than as an empty page.
 */
export function Loading({ label = 'Wird geladen …', className = '' }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={`flex min-h-[40vh] flex-col items-center justify-center gap-4 ${className}`}>
      <span className="loader" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </span>
      <p className="text-[16px] font-medium text-muted">{label}</p>
    </div>
  );
}
