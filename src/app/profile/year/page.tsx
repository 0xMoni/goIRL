import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getAllEvents } from "@/lib/events";
import { spanDays } from "@/lib/event-display";
import { TOPIC_BY_SLUG } from "@/data/topics";
import { ShareButton } from "@/components/share-button";
import { SITE_URL } from "@/lib/ics";
import type { TechEvent } from "@/types/event";

export const metadata = { title: "Your year IRL · goIRL" };

const HOUR = 60 * 60 * 1000;

/** Time actually spent at an event: a 3-day hackathon isn't 72 hours awake. */
function hoursAt(e: TechEvent) {
  const raw = (Date.parse(e.endsAt) - Date.parse(e.startsAt)) / HOUR;
  return Math.max(1, Math.min(raw, spanDays(e) * 10));
}

function topCounts(values: string[], n: number) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

export default async function YearPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=/profile/year");

  const now = new Date();
  const year = now.getFullYear();
  const mine = (await getAllEvents()).filter((e) => session.rsvps.includes(e.id));
  const thisYear = mine.filter((e) => new Date(e.startsAt).getFullYear() === year);
  const attended = thisYear
    .filter((e) => new Date(e.endsAt) < now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const stillToGo = thisYear.filter((e) => new Date(e.endsAt) >= now).length;

  const inPerson = attended.filter((e) => !e.isVirtual);
  const hours = Math.round(inPerson.reduce((sum, e) => sum + hoursAt(e), 0));
  const cities = [...new Set(inPerson.map((e) => e.city).filter(Boolean))] as string[];
  const solo = attended.filter((e) => session.soloRsvps.includes(e.id)).length;
  const topics = topCounts(attended.flatMap((e) => e.topics), 3);
  const organizers = topCounts(attended.map((e) => e.organizer), 3);

  const months = new Map<string, TechEvent[]>();
  for (const e of attended) {
    const m = new Date(e.startsAt).toLocaleDateString("en-IN", { month: "long", timeZone: e.timezone });
    months.set(m, [...(months.get(m) ?? []), e]);
  }

  const shareText =
    attended.length === 0
      ? `I'm on goIRL, finding tech events to show up to in ${year}.`
      : `My ${year} IRL: ${attended.length} tech ${attended.length === 1 ? "event" : "events"}, ${hours} hours offline${
          cities.length > 0 ? `, ${cities.length} ${cities.length === 1 ? "city" : "cities"}` : ""
        }. Log off. Show up.`;

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14">
      <Link
        href="/profile"
        className="text-sm text-[var(--muted)] transition-colors hover:text-[var(--foreground)]"
      >
        ← Back to profile
      </Link>

      <section className="relative mt-6 overflow-hidden rounded-[28px] bg-accent px-6 pb-8 pt-7 text-white sm:px-10 sm:pb-10 sm:pt-9">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-saffron/40 blur-3xl"
        />
        <p className="relative text-[15px] font-semibold text-white/80">
          {session.name.split(" ")[0]}&apos;s {year}
        </p>
        <h1 className="relative mt-1 text-[44px] font-black leading-[0.95] tracking-[-0.04em] sm:text-[64px]">
          {attended.length === 0 ? (
            <>Nothing yet.<br />Plenty of year left.</>
          ) : (
            <>
              {hours} hours
              <br />
              offline.
            </>
          )}
        </h1>

        {attended.length > 0 && (
          <dl className="relative mt-8 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
            <Stat value={attended.length} label={attended.length === 1 ? "event" : "events"} />
            <Stat value={cities.length} label={cities.length === 1 ? "city" : "cities"} />
            <Stat value={solo} label="went solo" />
            <Stat value={stillToGo} label="still to go" />
          </dl>
        )}
      </section>

      <div className="mt-4 flex justify-end">
        <div className="w-full sm:w-56">
          <ShareButton title={`My ${year} IRL`} text={shareText} url={SITE_URL} />
        </div>
      </div>

      {attended.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-[var(--border-strong)] p-8 text-center">
          <p className="text-base font-semibold text-[var(--foreground)]">
            Mark events as &ldquo;I&apos;m going&rdquo; and they&apos;ll add up here.
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {stillToGo > 0
              ? `You've got ${stillToGo} coming up. They count once they've happened.`
              : "Pick one this week to start."}
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white"
          >
            Browse events
          </Link>
        </div>
      ) : (
        <>
          {(topics.length > 0 || organizers.length > 0 || cities.length > 0) && (
            <section className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-3">
              {cities.length > 0 && <TopList title="Cities" items={cities.map((c) => [c, 0])} />}
              {topics.length > 0 && (
                <TopList
                  title="What you were into"
                  items={topics.map(([t, n]) => [TOPIC_BY_SLUG[t]?.label ?? t, n])}
                />
              )}
              {organizers.length > 0 && <TopList title="Your regulars" items={organizers} />}
            </section>
          )}

          <section className="mt-12">
            <h2 className="text-lg font-bold tracking-tight text-[var(--foreground)]">Where you showed up</h2>
            <ol className="mt-4 space-y-6">
              {[...months.entries()].map(([month, events]) => (
                <li key={month}>
                  <p className="text-sm font-semibold text-saffron">{month}</p>
                  <ul className="mt-2 divide-y divide-[var(--border)] border-y border-[var(--border)]">
                    {events.map((e) => (
                      <li key={e.id}>
                        <Link
                          href={`/events/${e.id}`}
                          className="flex items-baseline justify-between gap-4 py-3 transition-colors hover:text-accent"
                        >
                          <span className="min-w-0 truncate font-medium text-[var(--foreground)]">{e.title}</span>
                          <span className="shrink-0 text-sm text-[var(--muted)]">
                            {e.isVirtual ? "Online" : e.city}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </main>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd>
        <span className="block text-[32px] font-black leading-none tracking-[-0.03em] tabular-nums">{value}</span>
        <span className="mt-1 block text-sm font-medium text-white/75">{label}</span>
      </dd>
    </div>
  );
}

function TopList({ title, items }: { title: string; items: [string, number][] }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-[var(--muted)]">{title}</h2>
      <ul className="mt-2 space-y-1.5">
        {items.map(([name, n]) => (
          <li key={name} className="flex items-baseline justify-between gap-3 text-[15px]">
            <span className="min-w-0 truncate font-semibold text-[var(--foreground)]">{name}</span>
            {n > 0 && <span className="shrink-0 text-sm tabular-nums text-[var(--muted)]">{n}×</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
