"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { TOPICS } from "@/data/topics";

function setParam(params: URLSearchParams, key: string, value: string | null) {
  const next = new URLSearchParams(params);
  if (value === null || value === "" || value === "all") {
    next.delete(key);
  } else {
    next.set(key, value);
  }
  return next;
}

export function EventFilters({ cities }: { cities: string[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const topic = params.get("topic");
  const city = params.get("city") ?? "all";
  const mode = params.get("mode") ?? "all";
  const vibe = params.get("vibe") ?? "all";
  const q = params.get("q") ?? "";
  const past = params.get("past") === "true";

  function updateParam(key: string, value: string | null) {
    const next = setParam(params, key, value);
    const qs = next.toString();
    startTransition(() => {
      router.push(qs ? `/dashboard?${qs}` : "/dashboard", { scroll: false });
    });
  }

  // Search waits for a pause in typing instead of re-rendering per keystroke.
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);
  function onSearch(v: string) {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      if (v.trim().length === 0 || v.trim().length >= 2) updateParam("q", v.trim());
    }, 350);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <input
          key={q === "" ? "empty" : "search"}
          type="search"
          defaultValue={q}
          aria-label="Search events"
          placeholder="Search events, organizers, topics…"
          className="w-full rounded-full border border-black/10 bg-white px-5 py-3 text-sm outline-none transition-colors placeholder:text-black/40 focus:border-black/30 dark:border-white/15 dark:bg-white/[0.02] dark:placeholder:text-white/40 dark:focus:border-white/40"
          onChange={(e) => onSearch(e.currentTarget.value)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => updateParam("topic", null)}
          aria-pressed={!topic}
          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
            !topic
              ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
              : "border-black/10 text-black/70 hover:border-black/30 dark:border-white/15 dark:text-white/70 dark:hover:border-white/40"
          }`}
        >
          All topics
        </button>
        {TOPICS.map((t) => {
          const active = topic === t.slug;
          return (
            <button
              key={t.slug}
              type="button"
              onClick={() => updateParam("topic", active ? null : t.slug)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                  : "border-black/10 text-black/70 hover:border-black/30 dark:border-white/15 dark:text-white/70 dark:hover:border-white/40"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${t.color}`} aria-hidden />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-xs text-black/60 dark:text-white/60">
          City
          <select
            value={city}
            onChange={(e) => updateParam("city", e.currentTarget.value)}
            className="rounded-md border border-black/10 bg-white px-2.5 py-1.5 text-xs text-black focus:border-black/40 focus:outline-none dark:border-white/15 dark:bg-white/[0.02] dark:text-white"
          >
            <option value="all">All cities</option>
            {[...new Set([...(city !== "all" ? [city] : []), ...cities])].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            <option value="Online">Online</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-2 text-xs text-black/60 dark:text-white/60">
          Mode
          <select
            value={mode}
            onChange={(e) => updateParam("mode", e.currentTarget.value)}
            className="rounded-md border border-black/10 bg-white px-2.5 py-1.5 text-xs text-black focus:border-black/40 focus:outline-none dark:border-white/15 dark:bg-white/[0.02] dark:text-white"
          >
            <option value="all">All</option>
            <option value="in-person">In person</option>
            <option value="virtual">Virtual</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-2 text-xs text-black/60 dark:text-white/60">
          Vibe
          <select
            value={vibe}
            onChange={(e) => updateParam("vibe", e.currentTarget.value)}
            className="rounded-md border border-black/10 bg-white px-2.5 py-1.5 text-xs text-black focus:border-black/40 focus:outline-none dark:border-white/15 dark:bg-white/[0.02] dark:text-white"
          >
            <option value="all">All</option>
            <option value="workshop">🛠️ Workshop</option>
            <option value="networking-heavy">🤝 Networking-heavy</option>
            <option value="chill">😌 Chill</option>
            <option value="competitive">🏆 Competitive</option>
            <option value="beginner-friendly">👋 Beginner-friendly</option>
            <option value="talks-only">🎤 Talks-only</option>
            <option value="social-mixer">🎉 Social mixer</option>
            <option value="hands-on">🔧 Hands-on</option>
            <option value="high-energy">⚡ High-energy</option>
            <option value="intimate">👥 Intimate</option>
          </select>
        </label>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-black/60 dark:text-white/60">
          <input
            type="checkbox"
            checked={past}
            onChange={(e) => updateParam("past", e.currentTarget.checked ? "true" : null)}
            className="h-3.5 w-3.5 rounded border-black/20 accent-[var(--accent)] dark:border-white/20"
          />
          Show past events
        </label>

        {(topic || city !== "all" || mode !== "all" || vibe !== "all" || q || past) && (
          <button
            type="button"
            onClick={() => {
              startTransition(() => router.push("/dashboard", { scroll: false }));
            }}
            className="ml-auto text-xs font-medium text-black/60 underline-offset-4 hover:underline dark:text-white/60"
          >
            Clear filters
          </button>
        )}

        {isPending && (
          <span role="status" className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none" aria-hidden />
            Updating
          </span>
        )}
      </div>
    </div>
  );
}
