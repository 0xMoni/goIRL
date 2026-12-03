import { getUpcomingEvents } from "@/lib/events";
import { EventMapClient } from "@/components/event-map-client";

export const metadata = {
  title: "Map · goIRL",
  description: "See in-person tech events across India on a map.",
};

export default async function MapPage() {
  const events = await getUpcomingEvents({});

  return (
    <main className="h-[calc(100dvh-3.5rem)] w-full">
      <EventMapClient events={events} />
    </main>
  );
}
