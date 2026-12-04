import type { TechEvent, VibeTag } from "@/types/event";

// Shared display helpers for cards, the map list and agenda grouping.
// Everything is computed in the event's own timezone so "Tomorrow" means
// tomorrow where the event happens, not wherever the server runs.

const DAY_MS = 24 * 60 * 60 * 1000;

function tzOf(event: TechEvent) {
  return event.timezone || "Asia/Kolkata";
}

/** YYYY-MM-DD for a date in the given timezone. */
function dayKey(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Whole calendar days between two dates, measured in a timezone. */
export function calendarDaysBetween(from: Date, to: Date, timeZone: string) {
  const a = Date.parse(dayKey(from, timeZone));
  const b = Date.parse(dayKey(to, timeZone));
  return Math.round((b - a) / DAY_MS);
}

export function dateParts(event: TechEvent) {
  const d = new Date(event.startsAt);
  const timeZone = tzOf(event);
  const fmt = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-IN", { timeZone, ...opts }).format(d);
  return {
    weekday: fmt({ weekday: "short" }),
    day: fmt({ day: "numeric" }),
    month: fmt({ month: "short" }),
    time: fmt({ hour: "numeric", minute: "2-digit", hour12: true }).replace(":00", "").toLowerCase(),
  };
}

/** Number of calendar days the event spans (1 for a same-day event). */
export function spanDays(event: TechEvent) {
  return (
    calendarDaysBetween(new Date(event.startsAt), new Date(event.endsAt), tzOf(event)) + 1
  );
}

/** Human "when": "Live now", "Tonight, 7 pm", "Tomorrow, 10 am", "Sat, 11 am", "in 3 weeks". */
export function whenLabel(event: TechEvent, now = new Date()) {
  const start = new Date(event.startsAt);
  const end = new Date(event.endsAt);
  if (now >= start && now <= end) return "Live now";

  const { weekday, time } = dateParts(event);
  const days = calendarDaysBetween(now, start, tzOf(event));
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: tzOf(event), hour: "numeric", hour12: false }).format(start),
  );

  if (days <= 0) return `${hour >= 17 ? "Tonight" : "Today"}, ${time}`;
  if (days === 1) return `Tomorrow, ${time}`;
  if (days < 7) return `${weekday}, ${time}`;
  if (days < 14) return `Next ${weekday}, ${time}`;
  if (days < 45) return `In ${Math.round(days / 7)} weeks`;
  return `In ${Math.round(days / 30)} months`;
}

export type WhenBucket = "now" | "week" | "month" | "later";

/** Coarse bucket used to colour map pins and card accents. */
export function whenBucket(event: TechEvent, now = new Date()): WhenBucket {
  const start = new Date(event.startsAt);
  if (now >= start && now <= new Date(event.endsAt)) return "now";
  const days = calendarDaysBetween(now, start, tzOf(event));
  if (days <= 0) return "now";
  if (days < 7) return "week";
  if (days < 31) return "month";
  return "later";
}

const SOLO_VIBES: VibeTag[] = ["beginner-friendly", "social-mixer", "chill", "intimate"];

/** Whether we can honestly tell someone this is fine to attend alone. */
export function isSoloFriendly(event: TechEvent) {
  if (event.isBeginnerFriendly) return true;
  return (event.vibeTags ?? []).some((v) => SOLO_VIBES.includes(v));
}

export const SOURCE_LABEL: Record<string, string> = {
  luma: "Lu.ma",
  devfolio: "Devfolio",
  mlh: "MLH",
  unstop: "Unstop",
  meetup: "Meetup",
  commudle: "Commudle",
  manual: "goIRL",
  "user-submission": "Community",
};

export type AgendaGroup = { key: string; label: string; events: TechEvent[] };

/**
 * Group chronologically sorted events into agenda sections:
 * Happening now / Today / Tomorrow / This weekend / This week / Next week / <Month Year>.
 */
export function groupForAgenda(events: TechEvent[], now = new Date()): AgendaGroup[] {
  const tz = "Asia/Kolkata";
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const todayDow = weekdays.indexOf(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now),
  );
  const daysToSunday = (7 - todayDow) % 7;

  const groups = new Map<string, AgendaGroup>();
  const push = (key: string, label: string, e: TechEvent) => {
    if (!groups.has(key)) groups.set(key, { key, label, events: [] });
    groups.get(key)!.events.push(e);
  };

  for (const e of events) {
    const start = new Date(e.startsAt);
    if (now >= start && now <= new Date(e.endsAt)) {
      push("now", "Happening now", e);
      continue;
    }
    const days = calendarDaysBetween(now, start, tz);
    const dow = (todayDow + days) % 7;
    if (days <= 0) push("today", "Today", e);
    else if (days === 1) push("tomorrow", "Tomorrow", e);
    else if (days <= daysToSunday && (dow === 6 || dow === 0)) push("weekend", "This weekend", e);
    else if (days <= daysToSunday) push("week", "Later this week", e);
    else if (days <= daysToSunday + 7) push("next-week", "Next week", e);
    else {
      const monthOf = (d: Date, opts: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat("en-IN", { timeZone: tz, ...opts }).format(d);
      const month = monthOf(start, { month: "long" });
      const year = monthOf(start, { year: "numeric" });
      const label =
        month === monthOf(now, { month: "long" }) && year === monthOf(now, { year: "numeric" })
          ? `Later in ${month}`
          : year === monthOf(now, { year: "numeric" })
            ? month
            : `${month} ${year}`;
      push(`m-${label}`, label, e);
    }
  }
  return [...groups.values()];
}
