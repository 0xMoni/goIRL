import Link from "next/link";
import type { TechEvent } from "@/types/event";
import { detectUrgency } from "@/lib/ranking";
import {
  SOURCE_LABEL,
  dateParts,
  isSoloFriendly,
  spanDays,
  whenBucket,
  whenLabel,
} from "@/lib/event-display";
import { VIBE_LABELS } from "@/components/vibe-chip";

// Gradient pairs for events without a cover. Picked per event id so the
// same event always gets the same poster.
const POSTER_GRADIENTS = [
  ["#7c3aed", "#db2777"],
  ["#2563eb", "#7c3aed"],
  ["#db2777", "#f97316"],
  ["#0891b2", "#2563eb"],
  ["#059669", "#0891b2"],
  ["#9333ea", "#4f46e5"],
  ["#e11d48", "#9333ea"],
  ["#ea580c", "#db2777"],
];

function hashOf(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Colour of the "when" line: hotter the sooner it is. */
const WHEN_TONE = {
  now: "text-rose-600 dark:text-rose-400",
  week: "text-fuchsia-700 dark:text-fuchsia-300",
  month: "text-purple-700 dark:text-purple-300",
  later: "text-[var(--muted)]",
} as const;

export function EventCard({ event, hideUrgency }: { event: TechEvent; hideUrgency?: boolean }) {
  const { weekday, day, month } = dateParts(event);
  const when = whenLabel(event);
  const bucket = whenBucket(event);
  const urgency = hideUrgency ? null : detectUrgency(event);
  const days = spanDays(event);
  const solo = isSoloFriendly(event);
  const isFeatured = !!event.isFeatured;
  const location = event.isVirtual ? "Online" : (event.city ?? "Venue TBA");
  const price = event.isFree || !event.price ? "Free" : `₹${event.price.toLocaleString("en-IN")}`;
  const vibes = (event.vibeTags ?? []).filter((v) => VIBE_LABELS[v]).slice(0, 2);
  const [g1, g2] = POSTER_GRADIENTS[hashOf(event.id) % POSTER_GRADIENTS.length];

  return (
    <Link
      href={`/events/${event.id}`}
      className={`group relative flex h-full flex-col rounded-[20px] bg-[var(--surface-raised)] shadow-[var(--shadow-sm)] ring-1 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
        isFeatured ? "ring-purple-500/30" : "ring-[var(--border)]"
      }`}
    >
      {/* Poster: the whole image, never cropped. Square Lu.ma posters sit on a
          blurred copy of themselves instead of being sliced into a strip. */}
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-t-[20px]">
        {event.coverImage ? (
          <>
            <img
              src={event.coverImage}
              alt=""
              aria-hidden
              loading="lazy"
              className="absolute inset-0 h-full w-full scale-125 object-cover opacity-80 blur-2xl saturate-150"
            />
            <img
              src={event.coverImage}
              alt=""
              loading="lazy"
              className="relative h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.03]"
            />
          </>
        ) : (
          <div
            className="flex h-full w-full items-end p-4"
            style={{ background: `linear-gradient(140deg, ${g1}, ${g2})` }}
          >
            <span className="line-clamp-3 text-[26px] font-black leading-[0.95] tracking-[-0.03em] text-white/95 [text-wrap:balance]">
              {event.title}
            </span>
          </div>
        )}

        {/* Only the most important signal goes on the poster. */}
        <div className="absolute left-3 top-3 flex gap-1.5">
          {urgency === "happening-today" && (
            <Badge className="bg-rose-600 text-white">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-70 motion-reduce:animate-none" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
              </span>
              {when === "Live now" ? "Live now" : "Today"}
            </Badge>
          )}
          {urgency === "closing-soon" && (
            <Badge className="bg-amber-400 text-amber-950">Registration closing</Badge>
          )}
          {isFeatured && (
            <Badge className="bg-gradient-to-r from-purple-600 to-pink-600 text-white">Staff pick</Badge>
          )}
        </div>
      </div>

      {/* Perforation: notches punched out of both edges plus a dashed tear line. */}
      <div className="relative h-0" aria-hidden>
        <span className="absolute -left-[9px] -top-[9px] h-[18px] w-[18px] rounded-full bg-[var(--background)] shadow-[inset_-1px_0_0_var(--border)]" />
        <span className="absolute -right-[9px] -top-[9px] h-[18px] w-[18px] rounded-full bg-[var(--background)] shadow-[inset_1px_0_0_var(--border)]" />
        <span className="absolute inset-x-4 top-0 border-t-2 border-dashed border-[var(--border-strong)]" />
      </div>

      {/* Stub */}
      <div className="flex flex-1 gap-4 p-4 pt-5">
        <div className="flex w-12 shrink-0 flex-col items-center text-center leading-none" suppressHydrationWarning>
          <span className="text-[11px] font-medium text-[var(--muted)]">{weekday}</span>
          <span className="mt-1 text-[32px] font-black tabular-nums tracking-[-0.04em] text-[var(--foreground)]">
            {day}
          </span>
          <span className="mt-1 text-[11px] font-semibold text-[var(--foreground)]/70">{month}</span>
          {days > 1 && (
            <span className="mt-2 rounded-full bg-[var(--foreground)]/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--foreground)]/70">
              {days} days
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <p suppressHydrationWarning className={`text-[12px] font-semibold ${WHEN_TONE[bucket]}`}>
            {when}
          </p>
          <h3 className="mt-0.5 line-clamp-2 text-[15px] font-bold leading-snug tracking-tight text-[var(--foreground)] [text-wrap:balance]">
            {event.title}
          </h3>
          <p className="mt-1 truncate text-[12px] text-[var(--muted)]">
            <span className="font-medium text-[var(--foreground)]/75">{location}</span>
            <span className="mx-1.5 opacity-40">/</span>
            {event.organizer || SOURCE_LABEL[event.source]}
          </p>

          <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                price === "Free"
                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                  : "bg-[var(--foreground)]/[0.06] text-[var(--foreground)]/75"
              }`}
            >
              {price}
            </span>
            {solo && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                <SoloIcon />
                Fine to go solo
              </span>
            )}
            {vibes.map((v) => (
              <span
                key={v}
                className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] font-medium text-[var(--foreground)]/65"
              >
                {VIBE_LABELS[v]}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Link>
  );
}

function Badge({ children, className }: { children: React.ReactNode; className: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm ${className}`}
    >
      {children}
    </span>
  );
}

function SoloIcon() {
  return (
    <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="7" r="4" />
      <path d="M5.5 21a6.5 6.5 0 0 1 13 0" />
    </svg>
  );
}
