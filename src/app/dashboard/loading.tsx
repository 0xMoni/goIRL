import { CardGridSkeleton, LoadingLabel } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:py-12">
      <LoadingLabel>Loading events</LoadingLabel>
      <div className="mb-8 h-9 w-64 animate-pulse rounded-lg bg-[var(--foreground)]/[0.08] motion-reduce:animate-none" />
      <div className="mb-8 h-12 w-full animate-pulse rounded-full bg-[var(--foreground)]/[0.05] motion-reduce:animate-none" />
      <CardGridSkeleton />
    </div>
  );
}
