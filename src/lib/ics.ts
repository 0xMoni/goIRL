import type { TechEvent } from "@/types/event";

export const SITE_URL = "https://goirl-tau.vercel.app";

/** ISO timestamp → "20260508T130000Z" (UTC). */
export function toIcsDate(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\;");
}

/** RFC 5545: lines longer than 75 octets are folded with CRLF + space. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  out.push(current);
  return out.join("\r\n ");
}

function vevent(event: TechEvent): string[] {
  const location = event.isVirtual ? "Online" : event.venue || event.city || "TBA";
  const description = [
    event.whyAttend,
    "",
    event.description,
    "",
    `Register: ${event.registerUrl}`,
    `On goIRL: ${SITE_URL}/events/${event.id}`,
    `Organized by: ${event.organizer}`,
  ]
    .filter((l) => l !== undefined)
    .join("\n");

  return [
    "BEGIN:VEVENT",
    `UID:${event.id}@goirl.in`,
    `DTSTAMP:${toIcsDate(new Date().toISOString())}`,
    `DTSTART:${toIcsDate(event.startsAt)}`,
    `DTEND:${toIcsDate(event.endsAt)}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    `LOCATION:${escapeIcs(location)}`,
    `URL:${SITE_URL}/events/${event.id}`,
    "END:VEVENT",
  ];
}

export function buildCalendar(events: TechEvent[], name?: string): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//goIRL//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(name
      ? [
          `X-WR-CALNAME:${escapeIcs(name)}`,
          // Ask calendar apps to re-check every 6 hours.
          "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
          "X-PUBLISHED-TTL:PT6H",
        ]
      : []),
    ...events.flatMap(vevent),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
