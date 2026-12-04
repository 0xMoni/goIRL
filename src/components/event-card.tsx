import Link from "next/link";
import type { TechEvent } from "@/types/event";
import { detectUrgency } from "@/lib/ranking";
import {
  SOURCE_LABEL,
  calendarDaysBetween,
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
  const { weekday, day, month, time } = dateParts(event);
  const when = whenLabel(event);
  // The line by the sticker says how soon ("Tomorrow"); the exact time
  // lives on the stub, like a ticket.
  const firstPart = when.split(",")[0];
  // "Sun" next to a sticker that already says Sun says nothing; count instead.
  const whenShort =
    firstPart === weekday
      ? `In ${calendarDaysBetween(new Date(), new Date(event.startsAt), event.timezone || "Asia/Kolkata")} days`
      : firstPart;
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

  // Each card picks up a faint glow from its own poster, so a grid of
  // cards reads as a wall of different events, not one stamped template.
  const glow = event.coverImage ? null : `linear-gradient(150deg, ${g1}, ${g2})`;

  return (
    <Link
      href={`/events/${event.id}`}
      aria-label={`${event.title}, ${when}, ${location}`}
      className="ticket group relative block h-full rounded-[22px] transition-[transform,filter] duration-200 ease-out hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      {/* A ticket: the edge and the body are both cut with notches at the
          tear line (see .ticket-edge / .ticket-body in globals.css), so the
          outline and shadow follow the notches instead of being painted on. */}
      <div
        className={`ticket-edge h-full rounded-[22px] p-px transition-colors duration-200 ${
          isFeatured ? "ticket-foil" : "bg-[var(--card-ring)] group-hover:bg-accent/50"
        }`}
      >
      <div className="ticket-body @container relative isolate flex h-full flex-col overflow-hidden rounded-[21px] bg-[var(--card)] p-2">
      {/* Poster-coloured glow under the text. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-2/3 overflow-hidden">
        {event.coverImage ? (
          <img
            src={event.coverImage}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full scale-150 object-cover opacity-[0.10] blur-3xl saturate-200 transition-opacity duration-300 group-hover:opacity-[0.16] dark:opacity-[0.16] dark:group-hover:opacity-[0.24]"
          />
        ) : (
          <div
            className="absolute inset-0 opacity-[0.08] blur-2xl transition-opacity duration-300 group-hover:opacity-[0.14] dark:opacity-[0.16] dark:group-hover:opacity-[0.24]"
            style={{ background: glow ?? undefined }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[var(--card)] via-transparent to-transparent" />
      </div>

      {/* Poster, mounted on the card with a small mat around it. */}
      <div className="relative aspect-square w-full overflow-hidden rounded-[16px] bg-[var(--foreground)]/[0.04] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.06]">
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

        {/* Holographic sheen that sweeps across on hover, like ticket foil. */}
        <span aria-hidden className="ticket-sheen pointer-events-none absolute inset-0" />

        {/* "Open" affordance, shown on hover. */}
        <span
          aria-hidden
          className="absolute right-2.5 top-2.5 flex h-8 w-8 translate-y-1 items-center justify-center rounded-full bg-white/90 text-neutral-900 opacity-0 shadow-sm backdrop-blur transition-[opacity,transform] duration-200 group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:transition-none"
        >
          <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 17 17 7M8 7h9v9" />
          </svg>
        </span>
      </div>

      <div className="relative flex flex-1 flex-col">
        {/* Tear-off desk calendar, stuck over the poster's bottom edge.
            The band colour matches the map legend: how soon it is. */}
        <div
          suppressHydrationWarning
          className="absolute -top-10 left-3 w-[60px] overflow-hidden rounded-[12px] bg-white text-center leading-none text-neutral-950 shadow-[0_8px_18px_-6px_rgba(0,0,0,0.45),0_1px_2px_rgba(0,0,0,0.2)] ring-1 ring-black/5 transition-transform duration-200 group-hover:rotate-0 motion-reduce:transition-none"
          style={{ transform: `rotate(${tilt}deg)` }}
        >
          <span className={`block py-[3px] text-[10.5px] font-bold uppercase tracking-[0.08em] text-white ${BAND[bucket]}`}>
            {month}
          </span>
          <span className="block pt-1 text-[25px] font-black tabular-nums tracking-[-0.04em]">{day}</span>
          <span className="block pb-1.5 pt-0.5 text-[10px] font-semibold text-neutral-500">{weekday}</span>
        </div>

        <div className="flex flex-1 flex-col px-2.5 pb-2 pt-3">
          <p
            suppressHydrationWarning
            className={`ml-[68px] flex min-h-[24px] items-center gap-1.5 text-[12.5px] font-semibold leading-tight ${WHEN_TONE[bucket]}`}
          >
            {bucket === "now" && (
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60 motion-reduce:animate-none" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
              </span>
            )}
            <span>{whenShort}</span>
          </p>
          <h3 className="mt-3 line-clamp-2 text-[15.5px] font-bold leading-snug tracking-tight text-[var(--foreground)] transition-colors [text-wrap:balance] group-hover:text-accent">
            {event.title}
          </h3>
          <p className="mt-1 truncate text-[12.5px] text-[var(--muted)]">
            by <span className="font-medium text-[var(--foreground)]/75">{event.organizer || SOURCE_LABEL[event.source]}</span>
          </p>
          {(solo || vibe || (event.goingCount ?? 0) > 0) && (
            <div className="mt-2.5 flex items-center gap-1.5 overflow-hidden">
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
                <Chip className="bg-accent/10 text-accent">{event.goingCount} going</Chip>
              )}
            </div>
          )}

          {/* Ticket stub: the tear line runs between the two notches. Its
              height is fixed so the notches (positioned from the bottom,
              --notch-y in globals.css) always line up with it. */}
          <div className="mt-auto pt-3">
            <div className="-mx-1.5 flex h-[60px] items-start gap-3 border-t-[1.5px] border-dashed border-[var(--border-strong)] px-1.5 pt-3">
              <dl className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3.5">
                <Field label="Entry">
                  <span className={price === "Free" ? "text-emerald-600 dark:text-emerald-400" : undefined}>{price}</span>
                </Field>
                <Field label="Where">{location}</Field>
                {days > 1 ? (
                  <Field label="Runs">{days} days</Field>
                ) : (
                  <Field label="Doors">
                    <span suppressHydrationWarning>{time}</span>
                  </Field>
                )}
              </dl>
              <Barcode seed={hash} />
            </div>
          </div>
        </div>
      </div>
      </div>
      </div>
    </Link>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10.5px] font-medium leading-none text-[var(--muted)]">{label}</dt>
      <dd className="mt-1.5 truncate text-[14px] font-bold leading-none tracking-tight text-[var(--foreground)] tabular-nums">
        {children}
      </dd>
    </div>
  );
}

/**
 * A little barcode, generated from the event id so every ticket's is its
 * own. Purely decorative.
 */
function Barcode({ seed }: { seed: number }) {
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  let n = seed || 1;
  while (x < 40) {
    n = (n * 1103515245 + 12345) & 0x7fffffff;
    const w = 1 + (n % 3) * 0.75;
    bars.push({ x, w });
    x += w + 1 + ((n >> 8) % 2);
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 42 30"
      className="hidden h-[30px] w-[42px] shrink-0 text-[var(--foreground)] opacity-70 @[290px]:block"
    >
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={30} fill="currentColor" />
      ))}
    </svg>
  );
}

/** Month band on the calendar sticker, same colours as the map legend. */
const BAND = {
  now: "bg-rose-600",
  week: "bg-amber-600",
  month: "bg-violet-600",
  later: "bg-neutral-500",
} as const;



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
