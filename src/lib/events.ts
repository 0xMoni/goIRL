import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { TechEvent } from "@/types/event";
import { filterEvents, sortByStart, type EventFilter } from "@/lib/event-utils";

export { filterEvents, sortByStart, formatEventDateRange, getRelativeTimeLabel } from "@/lib/event-utils";
export type { EventFilter } from "@/lib/event-utils";

export type EventRow = {
  id: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  timezone: string;
  city: string | null;
  country: string;
  is_virtual: boolean;
  register_url: string;
  organizer: string;
  source: string;
  source_id: string;
  topics: string[];
  cover_image: string | null;
  price: number | null;
  is_free: boolean;
  deadline: string | null;
  tags: string[] | null;
  difficulty: string | null;
  why_attend: string | null;
  perks: string[] | null;
  interested_count: number | null;
  vibe_tags: string[] | null;
  audience: string[] | null;
  is_beginner_friendly: boolean | null;
  comfort_note: string | null;
  is_featured: boolean | null;
  lat: number | null;
  lng: number | null;
  venue: string | null;
};

export function rowToEvent(row: EventRow): TechEvent {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    timezone: row.timezone,
    city: row.city,
    country: row.country,
    isVirtual: row.is_virtual,
    registerUrl: row.register_url,
    organizer: row.organizer,
    source: row.source as TechEvent["source"],
    sourceId: row.source_id,
    topics: row.topics ?? [],
    coverImage: row.cover_image ?? undefined,
    price: row.price,
    isFree: row.is_free,
    deadline: row.deadline ?? undefined,
    tags: row.tags ?? undefined,
    difficulty: (row.difficulty as TechEvent["difficulty"]) ?? undefined,
    whyAttend: row.why_attend ?? undefined,
    perks: row.perks ?? undefined,
    interestedCount: row.interested_count ?? undefined,
    vibeTags: (row.vibe_tags as TechEvent["vibeTags"]) ?? undefined,
    audience: (row.audience as TechEvent["audience"]) ?? undefined,
    isBeginnerFriendly: row.is_beginner_friendly ?? undefined,
    comfortNote: row.comfort_note ?? undefined,
    isFeatured: row.is_featured ?? undefined,
    lat: row.lat ?? undefined,
    lng: row.lng ?? undefined,
    venue: row.venue ?? undefined,
  };
}

// Every query is wrapped in React cache() so a page and its layout/header can
// ask for the same data without paying for a second database round trip.

async function fetchEvents(when: "upcoming" | "past" | "all"): Promise<TechEvent[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("events").select("*").eq("status", "published");
  const nowIso = new Date().toISOString();
  if (when === "upcoming") query = query.gte("ends_at", nowIso);
  if (when === "past") query = query.lt("ends_at", nowIso);
  const { data, error } = await query.order("starts_at", { ascending: true });

  if (error) {
    console.error(`fetchEvents(${when}):`, error);
    return [];
  }
  const events = (data ?? []).map((r) => rowToEvent(r as EventRow));
  if (when !== "upcoming" || events.length === 0) return events;

  // goIRL RSVP counts for the "N going" chip. Missing function (migration
  // not applied yet) just means no chips.
  const { data: counts } = await supabase.rpc("event_going_counts", {
    p_event_ids: events.map((e) => e.id),
  });
  const byId = new Map(
    ((counts ?? []) as { event_id: string; total: number }[]).map((c) => [c.event_id, Number(c.total)]),
  );
  for (const e of events) e.goingCount = byId.get(e.id) ?? 0;
  return events;
}

export const getAllEvents = cache(() => fetchEvents("all"));
const getUpcomingPool = cache(() => fetchEvents("upcoming"));
const getPastPool = cache(() => fetchEvents("past"));

export const getEventById = cache(async (id: string): Promise<TechEvent | undefined> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .eq("status", "published")
    .maybeSingle();

  if (error) {
    console.error("getEventById:", error);
    return undefined;
  }
  return data ? rowToEvent(data as EventRow) : undefined;
});

export async function getUpcomingEvents(filter: EventFilter = {}): Promise<TechEvent[]> {
  return sortByStart(filterEvents(await getUpcomingPool(), filter));
}

export async function getPastEvents(filter: EventFilter = {}): Promise<TechEvent[]> {
  return sortByStart(filterEvents(await getPastPool(), filter), "desc");
}
