import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { rowToEvent, type EventRow } from "@/lib/events";
import { buildCalendar } from "@/lib/ics";

// A private, subscribable calendar of everything a user RSVP'd to.
// The token in the URL is the only credential, so it's a random UUID the
// user can reset from their profile.
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token: raw } = await params;
  const token = raw.replace(/\.ics$/, "");
  if (!UUID.test(token)) return new NextResponse("Not found", { status: 404 });

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id")
    .eq("calendar_token", token)
    .maybeSingle();
  if (!profile) return new NextResponse("Not found", { status: 404 });

  // Keep the last 90 days too, so recent events don't vanish from the calendar.
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const { data: rows } = await admin
    .from("rsvps")
    .select("events!inner(*)")
    .eq("user_id", profile.id)
    .eq("events.status", "published")
    .gte("events.ends_at", since);

  const events = ((rows ?? []) as unknown as { events: EventRow }[]).map((r) => rowToEvent(r.events));

  return new NextResponse(buildCalendar(events, "goIRL: events I'm going to"), {
    status: 200,
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "cache-control": "private, max-age=900",
    },
  });
}
