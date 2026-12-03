import Link from "next/link";
import { getUpcomingEvents } from "@/lib/events";
import { EventMapClient } from "@/components/event-map-client";

export const metadata = {
  title: "Map · goIRL",
  description: "See in-person tech events across India on a map.",
};

export default async function MapPage() {
  const events = await getUpcomingEvents({});
  const inPerson = events.filter((e) => !e.isVirtual && e.city).length;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col px-5 py-8 sm:py-10 lg:h-[calc(100dvh-3.5rem)]">
      <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-4xl">
            What&apos;s near you
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {inPerson} in-person events coming up. Move the map and the list follows.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="self-start rounded-full border border-[var(--border-strong)] px-4 py-2 text-sm font-medium text-[var(--foreground)]/80 hover:border-purple-500/40 sm:self-auto"
        >
          Back to list view
        </Link>
      </header>

      <section className="min-h-0 flex-1">
        <EventMapClient events={events} />
      </section>
    </main>
  );
}
