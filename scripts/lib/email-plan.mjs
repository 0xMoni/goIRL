// Decides which emails go to whom. Pure functions: no network, no database,
// so the rules can be tested with plain objects (see scripts/test-email-plan.mjs).
//
// Input shapes (snake_case, straight from Supabase):
//   profiles:  { id, email, name, email_reminders, weekly_digest, organizer_alerts, email_token }
//   events:    { id, title, starts_at, ends_at, timezone, city, is_virtual, venue, organizer,
//                cover_image, topics, is_featured, created_at, register_url }
//   rsvps:     { user_id, event_id, going_solo, created_at }
//   follows:   { user_id, organizer, created_at }
//   topics:    { user_id, topic }
//   cities:    { user_id, city }
//   sentLog:   Set of "user_id|kind|ref"

const IST = "Asia/Kolkata";
const CREW_SIZE = 6;

export function istDay(date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function istWeekday(date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: IST, weekday: "short" }).format(date);
}

/** ISO week key ("2026-W49") for the IST date, used to send one digest per week. */
export function isoWeek(date) {
  const [y, m, d] = istDay(date).split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function addDays(date, n) {
  return new Date(date.getTime() + n * 86400000);
}

const norm = (s) => (s ?? "").trim().toLowerCase();

/** Solo crews per event: going-solo RSVPs in RSVP order, chunks of 6. Mirrors my_solo_crew() in SQL. */
export function soloCrews(rsvps, profilesById) {
  const byEvent = new Map();
  for (const r of rsvps) {
    if (!r.going_solo) continue;
    if (!byEvent.has(r.event_id)) byEvent.set(r.event_id, []);
    byEvent.get(r.event_id).push(r);
  }
  const crewOf = new Map(); // "event|user" -> [first names of the others]
  for (const [eventId, list] of byEvent) {
    list.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.user_id.localeCompare(b.user_id));
    for (let i = 0; i < list.length; i += CREW_SIZE) {
      const crew = list.slice(i, i + CREW_SIZE);
      for (const me of crew) {
        crewOf.set(
          `${eventId}|${me.user_id}`,
          crew
            .filter((o) => o.user_id !== me.user_id)
            .map((o) => firstName(profilesById.get(o.user_id)?.name))
            .filter(Boolean),
        );
      }
    }
  }
  return crewOf;
}

export function firstName(name) {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

/**
 * @returns {Array<{ user, kind, ref, events, crew? }>}
 *   kind: "day-before" | "morning-of" | "organizer" | "digest"
 *   ref:  what goes in email_log.ref (event id, or the ISO week for a digest)
 */
export function planEmails({ now, profiles, events, rsvps, follows, topics, cities, sentLog, forceDigest = false }) {
  const plan = [];
  const profilesById = new Map(profiles.map((p) => [p.id, p]));
  const eventsById = new Map(events.map((e) => [e.id, e]));
  const sent = (user, kind, ref) => sentLog.has(`${user}|${kind}|${ref}`);
  const today = istDay(now);
  const tomorrow = istDay(addDays(now, 1));
  const crews = soloCrews(rsvps, profilesById);

  // 1. Reminders: one email per event, the day before and the morning of.
  for (const r of rsvps) {
    const user = profilesById.get(r.user_id);
    const event = eventsById.get(r.event_id);
    if (!user?.email || !user.email_reminders || !event) continue;
    const startDay = istDay(new Date(event.starts_at));
    const kind = startDay === today ? "morning-of" : startDay === tomorrow ? "day-before" : null;
    if (!kind || new Date(event.starts_at) < now) continue;
    if (sent(user.id, kind, event.id)) continue;
    plan.push({
      user,
      kind,
      ref: event.id,
      events: [event],
      crew: r.going_solo ? (crews.get(`${event.id}|${user.id}`) ?? []) : null,
    });
  }

  // 2. New events from organizers people follow. Only events added after the
  //    follow and in the last 2 days, so following someone doesn't dump their
  //    whole back catalogue on you. One email per person, listing them all.
  const since = addDays(now, -2);
  const fresh = events.filter(
    (e) => new Date(e.created_at) >= since && new Date(e.starts_at) > now,
  );
  const followsByUser = new Map();
  for (const f of follows) {
    if (!followsByUser.has(f.user_id)) followsByUser.set(f.user_id, []);
    followsByUser.get(f.user_id).push(f);
  }
  for (const [userId, list] of followsByUser) {
    const user = profilesById.get(userId);
    if (!user?.email || !user.organizer_alerts) continue;
    const matches = fresh.filter((e) =>
      list.some((f) => norm(f.organizer) === norm(e.organizer) && new Date(e.created_at) >= new Date(f.created_at)),
    );
    const unsent = matches.filter((e) => !sent(userId, "organizer", e.id));
    if (unsent.length === 0) continue;
    plan.push({ user, kind: "organizer", ref: unsent.map((e) => e.id), events: unsent });
  }

  // 3. Monday digest: the 5 best events in the next 7 days in your cities.
  if (forceDigest || istWeekday(now) === "Mon") {
    const week = isoWeek(now);
    const horizon = addDays(now, 7);
    const upcoming = events.filter((e) => new Date(e.starts_at) > now && new Date(e.starts_at) <= horizon);
    const goingCount = new Map();
    for (const r of rsvps) goingCount.set(r.event_id, (goingCount.get(r.event_id) ?? 0) + 1);
    const citiesByUser = groupValues(cities, "city");
    const topicsByUser = groupValues(topics, "topic");

    for (const user of profiles) {
      if (!user.email || !user.weekly_digest || sent(user.id, "digest", week)) continue;
      const myCities = new Set((citiesByUser.get(user.id) ?? []).map(norm));
      const myTopics = new Set(topicsByUser.get(user.id) ?? []);
      const pool = upcoming.filter(
        (e) => myCities.size === 0 || e.is_virtual || myCities.has(norm(e.city)),
      );
      const score = (e) =>
        (e.is_featured ? 3 : 0) +
        (e.topics ?? []).filter((t) => myTopics.has(t)).length * 2 +
        Math.min(goingCount.get(e.id) ?? 0, 5) +
        (e.cover_image ? 0.5 : 0) +
        (e.is_virtual ? -1 : 0);
      const picks = [...pool]
        .sort((a, b) => score(b) - score(a) || a.starts_at.localeCompare(b.starts_at))
        .slice(0, 5)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
      if (picks.length === 0) continue;
      plan.push({
        user,
        kind: "digest",
        ref: week,
        events: picks,
        cities: [...(citiesByUser.get(user.id) ?? [])],
      });
    }
  }

  return plan;
}

function groupValues(rows, field) {
  const out = new Map();
  for (const r of rows) {
    if (!out.has(r.user_id)) out.set(r.user_id, []);
    out.get(r.user_id).push(r[field]);
  }
  return out;
}
