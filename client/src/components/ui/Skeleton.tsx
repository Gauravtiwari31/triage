/** Grey bars in place of content that is still loading. `label` is what a screen reader hears. */
export function Skeleton({ label, lines = 4 }: { label: string; lines?: number }) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, line) => (
        <div
          key={line}
          aria-hidden="true"
          className="h-9 rounded-sm bg-wash motion-safe:animate-pulse"
        />
      ))}
    </div>
  );
}
