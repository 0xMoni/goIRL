import { LoadingLabel } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="h-[calc(100dvh-3.5rem)] w-full animate-pulse bg-[var(--foreground)]/[0.04] motion-reduce:animate-none">
      <LoadingLabel>Loading map</LoadingLabel>
    </div>
  );
}
