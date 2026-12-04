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
  ["#6d28d9", "#3b0764"],
  ["#4338ca", "#6d28d9"],
  ["#7c3aed", "#c2410c"],
  ["#0e7490", "#4338ca"],
  ["#047857", "#0e7490"],
  ["#9333ea", "#4f46e5"],
  ["#b45309", "#6d28d9"],
  ["#1e3a8a", "#7c3aed"],
];

function hashOf(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Colour of the "when" line: hotter the sooner it is. */
const WHEN_TONE = {
  now: "text-rose-600 dark:text-rose-400",
  week: "text-saffron",
  month: "text-accent",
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
  const vibe = (event.vibeTags ?? []).find((v) => VIBE_LABELS[v]);
  const hash = hashOf(event.id);
  const [g1, g2] = POSTER_GRADIENTS[hash % POSTER_GRADIENTS.length];
  // A tiny, per-card tilt so a grid of stickers feels hand-placed, not stamped.
  const tilt = [-4, -2.5, -3.5, -1.5][hash % 4];

  return (
    <Link
      href={`/events/${event.id}`}
      aria-label={`${event.title}, ${when}, ${location}`}
      className={`group relative flex h-full flex-col rounded-[22px] bg-[var(--card)] p-2 shadow-[var(--card-shadow)] ring-1 transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-1 hover:shadow-[var(--card-shadow-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
        isFeatured ? "ring-accent/50" : "ring-[var(--card-ring)] hover:ring-accent/45"
      }`}
    >
      {/* Poster, mounted on the card with a small mat around it. */}
      <div className="relative aspect-square w-full overflow-hidden rounded-[16px] bg-[var(--foreground)]/[0.04]">
        {event.coverImage ? (
          <>
            {/* Wide banners get a blurred copy of themselves behind them
                instead of empty bars; square posters simply fill. */}
            <img
              src={event.coverImage}
              alt=""
              aria-hidden
              loading="lazy"
              className="absolute inset-0 h-full w-full scale-125 object-cover opacity-90 blur-2xl saturate-150"
            />
            <img
              src={event.coverImage}
              alt=""
              loading="lazy"
              className="relative h-full w-full object-contain transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
            />
          </>
        ) : (
          <div
            className="flex h-full w-full items-end p-4 pb-10"
            style={{ background: `linear-gradient(150deg, ${g1}, ${g2})` }}
          >
            <span className="line-clamp-4 text-[26px] font-black leading-[0.95] tracking-[-0.03em] text-white [text-wrap:balance]">
              {event.title}
            </span>
          </div>
        )}

        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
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
            <Badge className="bg-amber-300 text-amber-950">Registration closing</Badge>
          )}
          {isFeatured && (
            <Badge className="bg-accent text-white">Staff pick</Badge>
          )}
        </div>
      </div>

      {/* Date sticker, stuck over the poster's bottom edge. */}
      <div className="relative flex flex-1 flex-col">
        <div
          suppressHydrationWarning
          className="absolute -top-9 left-3 flex w-[58px] flex-col items-center rounded-[14px] bg-white px-1 pb-1.5 pt-1 text-center leading-none text-neutral-950 shadow-[0_6px_16px_-4px_rgba(0,0,0,0.35),0_1px_2px_rgba(0,0,0,0.2)] ring-1 ring-black/5 transition-transform duration-200 group-hover:rotate-0 motion-reduce:transition-none"
          style={{ transform: `rotate(${tilt}deg)` }}
        >
          <span className="text-[10px] font-semibold text-neutral-500">{weekday}</span>
          <span className="mt-0.5 text-[26px] font-black tabular-nums tracking-[-0.04em]">{day}</span>
          <span className="text-[11px] font-bold text-amber-700">{month}</span>
        </div>

        <div className="flex flex-1 flex-col px-2.5 pb-2 pt-3">
          <p
            suppressHydrationWarning
            className={`ml-[66px] min-h-[24px] text-[12.5px] font-semibold leading-tight ${WHEN_TONE[bucket]}`}
          >
            {when}
            {days > 1 && <span className="font-medium text-[var(--muted)]"> for {days} days</span>}
          </p>
          <h3 className="mt-2.5 line-clamp-2 text-[15.5px] font-bold leading-snug tracking-tight text-[var(--foreground)] [text-wrap:balance]">
            {event.title}
          </h3>
          <p className="mt-1 truncate text-[12.5px] text-[var(--muted)]">
            <span className="font-medium text-[var(--foreground)]/75">{location}</span>
            <span className="mx-1.5 opacity-40">/</span>
            {event.organizer || SOURCE_LABEL[event.source]}
          </p>

          <div className="mt-auto flex items-center gap-1.5 overflow-hidden pt-3">
            <Chip
              className={
                price === "Free"
                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                  : "bg-[var(--foreground)]/[0.06] text-[var(--foreground)]/75"
              }
            >
              {price}
            </Chip>
            {solo ? (
              <Chip className="bg-sky-500/12 text-sky-700 dark:text-sky-300">
                <SoloIcon />
                Fine to go solo
              </Chip>
            ) : vibe ? (
              <Chip className="border border-[var(--border-strong)] text-[var(--foreground)]/70">
                {VIBE_LABELS[vibe]}
              </Chip>
            ) : null}
            {(event.goingCount ?? 0) > 0 && (
              <Chip className="bg-accent/10 text-accent">
                {event.goingCount} going
              </Chip>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

function Chip({ children, className }: { children: React.ReactNode; className: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${className}`}
    >
      {children}
    </span>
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
