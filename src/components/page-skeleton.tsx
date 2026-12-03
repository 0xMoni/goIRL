export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-[22px] bg-[var(--surface-raised)] p-2 ring-1 ring-[var(--border)]">
          <div className="aspect-square animate-pulse rounded-[16px] bg-[var(--foreground)]/[0.06] motion-reduce:animate-none" />
          <div className="space-y-2 p-3">
            <div className="h-3 w-24 animate-pulse rounded bg-[var(--foreground)]/[0.08] motion-reduce:animate-none" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-[var(--foreground)]/[0.08] motion-reduce:animate-none" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--foreground)]/[0.06] motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LoadingLabel({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="sr-only">
      {children}
    </p>
  );
}
