import { CardGridSkeleton, LoadingLabel } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-10 sm:py-12">
      <LoadingLabel>Loading your profile</LoadingLabel>
      <div className="mb-10 flex items-center gap-4">
        <div className="h-16 w-16 animate-pulse rounded-full bg-[var(--foreground)]/[0.08] motion-reduce:animate-none" />
        <div className="h-7 w-48 animate-pulse rounded-lg bg-[var(--foreground)]/[0.08] motion-reduce:animate-none" />
      </div>
      <CardGridSkeleton count={2} />
    </main>
  );
}
