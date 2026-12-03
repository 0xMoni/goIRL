import { LoadingLabel } from "@/components/page-skeleton";

export default function Loading() {
  const bar = "animate-pulse rounded-lg bg-[var(--foreground)]/[0.08] motion-reduce:animate-none";
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8">
      <LoadingLabel>Loading event</LoadingLabel>
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className={`aspect-[16/10] w-full rounded-[22px] ${bar}`} />
          <div className={`h-9 w-3/4 ${bar}`} />
          <div className={`h-4 w-1/2 ${bar}`} />
        </div>
        <div className={`h-64 rounded-[22px] ${bar}`} />
      </div>
    </div>
  );
}
