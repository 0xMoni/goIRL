import Link from "next/link";
import type { TechEvent } from "@/types/event";
import { getUpcomingEvents } from "@/lib/events";
import { getSession } from "@/lib/auth";
import { EventCard } from "@/components/event-card";
import { dateParts, isSoloFriendly, whenBucket } from "@/lib/event-display";
import { VIBE_LABELS } from "@/components/vibe-chip";

// Where each poster is pinned on the wall: position (% of the wall), size
// (% of wall width) and tilt. Hand-placed so it reads like a noticeboard.
const PINS = [
  { left: 2, top: 6, size: 40, tilt: -6 },
  { left: 44, top: 0, size: 34, tilt: 4 },
  { left: 66, top: 30, size: 33, tilt: -3 },
  { left: 22, top: 44, size: 36, tilt: 3 },
  { left: 0, top: 62, size: 26, tilt: -9 },
  { left: 58, top: 66, size: 30, tilt: 7 },
];

export default async function LandingPage() {
  const [session, upcoming] = await Promise.all([getSession(), getUpcomingEvents()]);

  const inPerson = upcoming.filter((e) => !e.isVirtual);
  const thisWeek = upcoming.filter((e) => ["now", "week"].includes(whenBucket(e)));
  const wall = pickWall(upcoming);
  const showingThisWeek = thisWeek.length >= 4;
  const nextUp = (showingThisWeek ? thisWeek : upcoming).slice(0, 4);
  const soloCount = upcoming.filter(isSoloFriendly).length;
  const example = upcoming.find((e) => isSoloFriendly(e) && e.comfortNote && (e.vibeTags?.length ?? 0) > 0);

  const cityCounts = new Map<string, number>();
  for (const e of inPerson) if (e.city) cityCounts.set(e.city, (cityCounts.get(e.city) ?? 0) + 1);
  const cities = [...cityCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

  const signUp = session
    ? { href: "/dashboard", label: "Open your feed" }
    : { href: "/login?mode=signup", label: "Sign up free" };

  return (
    <main className="flex flex-col">
      {/* Hero: the headline beside a wall of this week's real posters */}
      <section className="overflow-hidden">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pb-16 pt-12 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-8 lg:pb-24 lg:pt-20">
          <div className="max-w-xl">
            <h1 className="text-[clamp(3.4rem,10vw,6.75rem)] font-black leading-[0.86] tracking-[-0.055em] text-[var(--foreground)]">
              Log off.
              <br />
              Show up.
            </h1>
            <p className="mt-7 max-w-md text-lg leading-relaxed text-[var(--foreground)]/75">
              Hackathons, meetups and workshops across India, and whether
              they&apos;re fine to walk into alone.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center rounded-full bg-accent px-6 py-3.5 text-[15px] font-semibold text-accent-ink shadow-[0_10px_30px_-12px_color-mix(in_srgb,var(--accent)_80%,transparent)] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                See what&apos;s on this week
              </Link>
              <Link
                href="/map"
                className="inline-flex items-center justify-center rounded-full border border-[var(--border-strong)] px-6 py-3.5 text-[15px] font-semibold text-[var(--foreground)]/85 transition-colors hover:border-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Find events near me
              </Link>
            </div>

            <p className="mt-8 max-w-sm text-sm leading-relaxed text-[var(--muted)]">
              <span className="font-semibold text-[var(--foreground)]">{upcoming.length}</span> upcoming
              events in <span className="font-semibold text-[var(--foreground)]">{cityCounts.size}</span>{" "}
              cities, pulled from Lu.ma, Meetup, Devfolio, Unstop, MLH and Commudle every 6 hours.
            </p>
          </div>

          <PosterWall events={wall} />
        </div>
      </section>

      {/* This week: real cards, so the page is useful before you click anything */}
      {nextUp.length > 0 && (
        <section className="border-t border-[var(--border)] py-16 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-5">
            <div className="mb-8 flex items-end justify-between gap-4">
              <h2 className="text-3xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl">
                {showingThisWeek ? "Coming up this week" : "Coming up next"}
              </h2>
              <Link
                href="/dashboard"
                className="shrink-0 text-sm font-semibold text-accent underline-offset-4 hover:underline"
              >
                See all {upcoming.length}
              </Link>
            </div>
            {/* Swipeable row on phones, grid from tablet up */}
            <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-x-5 sm:gap-y-7 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
              {nextUp.map((e) => (
                <div key={e.id} className="w-[78%] shrink-0 snap-start sm:w-auto">
                  <EventCard event={e} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Going alone: the thing other event sites don't tell you */}
      <section className="border-t border-[var(--border)] py-16 sm:py-24">
        <div className="mx-auto grid w-full max-w-6xl gap-12 px-5 lg:grid-cols-2 lg:items-center">
          <div className="max-w-lg">
            <h2 className="text-3xl font-bold leading-[1.05] tracking-tight text-[var(--foreground)] sm:text-5xl">
              Going alone? Most people are.
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-[var(--foreground)]/75">
              Lu.ma tells you when. Devfolio tells you where. Neither tells you
              whether you&apos;ll be the only one without a group.
            </p>
            <p className="mt-4 text-lg leading-relaxed text-[var(--foreground)]/75">
              Every event here gets a vibe (chill, hands-on, competitive) and,
              where it fits, a{" "}
              <span className="whitespace-nowrap font-semibold text-sky-700 dark:text-sky-300">
                Fine to go solo
              </span>{" "}
              label. Right now that&apos;s {soloCount} of {upcoming.length} events.
            </p>
          </div>

          {example && <SoloExample event={example} />}
        </div>
      </section>

      {/* Cities: real counts, each one a shortcut into the filtered list */}
      {cities.length > 0 && (
        <section className="border-t border-[var(--border)] py-16 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-5">
            <h2 className="text-3xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl">
              Pick your city
            </h2>
            <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {cities.map(([city, count]) => (
                <li key={city}>
                  <Link
                    href={`/dashboard?city=${encodeURIComponent(city)}`}
                    className="group flex items-baseline justify-between gap-3 rounded-2xl border border-[var(--border-strong)] px-5 py-4 transition-colors hover:border-accent/60 hover:bg-accent/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <span className="truncate text-lg font-semibold text-[var(--foreground)]">{city}</span>
                    <span className="shrink-0 text-sm tabular-nums text-[var(--muted)]">
                      {count} {count === 1 ? "event" : "events"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* One clear ask at the end */}
      <section className="border-t border-[var(--border)] py-20 sm:py-28">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-8 px-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-xl">
            <h2 className="text-4xl font-black leading-[0.95] tracking-[-0.04em] text-[var(--foreground)] sm:text-6xl">
              Your feed, tuned to what you&apos;d go to.
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-[var(--foreground)]/75">
              Pick topics and cities once, and the events that fit you come first.
              Save the ones you&apos;re going to. Sign-in is a link in your email, no password.
            </p>
          </div>
          <Link
            href={signUp.href}
            className="inline-flex shrink-0 items-center justify-center rounded-full bg-accent px-7 py-4 text-base font-semibold text-white shadow-[0_10px_30px_-10px_color-mix(in_srgb,var(--accent)_70%,transparent)] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {signUp.label}
          </Link>
        </div>
      </section>
    </main>
  );
}

/** Soonest events that have a poster, at most one per organiser so the wall varies. */
function pickWall(events: TechEvent[]) {
  const seen = new Set<string>();
  const out: TechEvent[] = [];
  for (const e of events) {
    if (!e.coverImage || seen.has(e.organizer)) continue;
    seen.add(e.organizer);
    out.push(e);
    if (out.length === PINS.length) break;
  }
  return out;
}

function PosterWall({ events }: { events: TechEvent[] }) {
  if (events.length === 0) return null;
  return (
    <div className="relative mx-auto aspect-[1/1.02] w-full max-w-[560px] lg:max-w-none" aria-label="Posters for events coming up soon">
      {events.map((e, i) => {
        const pin = PINS[i];
        const { day, month } = dateParts(e);
        return (
          <Link
            key={e.id}
            href={`/events/${e.id}`}
            aria-label={e.title}
            className="poster-pin group absolute block focus-visible:z-20 focus-visible:outline-none"
            style={
              {
                left: `${pin.left}%`,
                top: `${pin.top}%`,
                width: `${pin.size}%`,
                zIndex: i + 1,
                "--tilt": `${pin.tilt}deg`,
                animationDelay: `${120 + i * 90}ms`,
              } as React.CSSProperties
            }
          >
            <span className="block rounded-[14px] bg-[var(--card)] p-[5%] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.55),0_2px_6px_rgba(0,0,0,0.12)] ring-1 ring-[var(--card-ring)] transition-transform duration-200 group-hover:z-30 group-hover:scale-[1.04] group-focus-visible:ring-2 group-focus-visible:ring-accent motion-reduce:transition-none">
              <img
                src={e.coverImage}
                alt=""
                className="block aspect-square w-full rounded-[9px] object-cover"
                loading={i < 3 ? "eager" : "lazy"}
              />
            </span>
            <span
              suppressHydrationWarning
              className="absolute -bottom-3 -left-2 flex flex-col items-center rounded-[10px] bg-white px-2 py-1 leading-none text-neutral-950 shadow-[0_6px_14px_-4px_rgba(0,0,0,0.4)]"
              style={{ transform: `rotate(${-pin.tilt * 1.4}deg)` }}
              aria-hidden
            >
              <span className="text-[clamp(14px,2vw,20px)] font-black tabular-nums tracking-tight">{day}</span>
              <span className="text-[10px] font-bold text-amber-700">{month}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function SoloExample({ event }: { event: TechEvent }) {
  const vibes = (event.vibeTags ?? []).filter((v) => VIBE_LABELS[v]).slice(0, 3);
  return (
    <Link
      href={`/events/${event.id}`}
      className="group block rounded-[24px] bg-[var(--card)] p-6 shadow-[var(--card-shadow)] ring-1 ring-[var(--card-ring)] transition-shadow hover:shadow-[var(--card-shadow-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:p-8"
    >
      <p className="text-sm text-[var(--muted)]">How an event looks on goIRL</p>
      <p className="mt-2 text-xl font-bold leading-snug tracking-tight text-[var(--foreground)] group-hover:underline group-hover:decoration-accent/50 group-hover:underline-offset-4">
        {event.title}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/12 px-3 py-1 text-sm font-semibold text-sky-700 dark:text-sky-300">
          <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="7" r="4" />
            <path d="M5.5 21a6.5 6.5 0 0 1 13 0" />
          </svg>
          Fine to go solo
        </span>
        {vibes.map((v) => (
          <span key={v} className="rounded-full border border-[var(--border-strong)] px-3 py-1 text-sm font-medium text-[var(--foreground)]/75">
            {VIBE_LABELS[v]}
          </span>
        ))}
      </div>
      <blockquote className="mt-6 border-l-2 border-sky-500/60 pl-4 text-lg leading-relaxed text-[var(--foreground)]/85">
        {event.comfortNote}
      </blockquote>
    </Link>
  );
}
