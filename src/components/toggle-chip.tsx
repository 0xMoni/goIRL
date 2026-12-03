"use client";

import { useOptimistic, useTransition } from "react";

/**
 * Pill that flips instantly on click (optimistic) while the server action
 * saves in the background. Used for followed topics and preferred cities.
 */
export function ToggleChip({
  action,
  name,
  value,
  active,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  name: string;
  value: string;
  active: boolean;
  children: React.ReactNode;
}) {
  const [optimisticActive, setOptimistic] = useOptimistic(active);
  const [, startTransition] = useTransition();

  return (
    <button
      type="button"
      aria-pressed={optimisticActive}
      onClick={() => {
        startTransition(async () => {
          setOptimistic(!optimisticActive);
          const fd = new FormData();
          fd.set(name, value);
          await action(fd);
        });
      }}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 ${
        optimisticActive
          ? "border-[var(--foreground)] bg-[var(--foreground)] text-[var(--background)]"
          : "border-[var(--border-strong)] text-[var(--foreground)]/75 hover:border-[var(--foreground)]/40"
      }`}
    >
      {children}
    </button>
  );
}
