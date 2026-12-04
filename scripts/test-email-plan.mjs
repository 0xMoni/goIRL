#!/usr/bin/env node
// Checks the email rules with made-up data. Run: node scripts/test-email-plan.mjs [dir-to-write-previews]
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { planEmails, isoWeek } from "./lib/email-plan.mjs";
import { render } from "./lib/email-templates.mjs";

// Monday 7 Dec 2026, 08:00 IST
const now = new Date("2026-12-07T02:30:00Z");
const at = (iso) => new Date(iso).toISOString();
const ev = (id, starts, extra = {}) => ({
  id,
  title: `Event ${id}`,
  starts_at: at(starts),
  ends_at: at(new Date(+new Date(starts) + 3 * 3600e3)),
  timezone: "Asia/Kolkata",
  city: "Bengaluru",
  is_virtual: false,
  venue: "Venue",
  organizer: "Org A",
  cover_image: null,
  topics: ["ai"],
  is_featured: false,
  created_at: at("2026-11-01T00:00:00Z"),
  register_url: "https://x.test",
  ...extra,
});
const person = (id) => ({
  id,
  email: `${id}@test.dev`,
  name: `${id[0].toUpperCase()}${id.slice(1)} Person`,
  email_reminders: true,
  weekly_digest: true,
  organizer_alerts: true,
  email_token: "00000000-0000-4000-8000-000000000000",
});

const profiles = ["ana", "ben", "cat", "dev", "eve", "fay", "gus", "hal"].map(person);
profiles.find((p) => p.id === "hal").email_reminders = false;

const events = [
  ev("today", "2026-12-07T13:30:00+05:30"),
  ev("tomorrow", "2026-12-08T18:00:00+05:30"),
  ev("later", "2026-12-11T10:00:00+05:30", { city: "Mumbai" }),
  ev("past", "2026-12-06T10:00:00+05:30"),
  ev("fresh", "2026-12-20T10:00:00+05:30", { organizer: "org b", created_at: at("2026-12-06T12:00:00Z") }),
];

const rsvps = [
  { user_id: "ana", event_id: "today", going_solo: false, created_at: at("2026-12-01T00:00:00Z") },
  { user_id: "hal", event_id: "today", going_solo: false, created_at: at("2026-12-01T00:00:00Z") },
  // 7 solo people for "tomorrow" → crews of 6 and 1
  ...["ben", "cat", "dev", "eve", "fay", "gus", "ana"].map((u, i) => ({
    user_id: u,
    event_id: "tomorrow",
    going_solo: true,
    created_at: at(`2026-12-0${1 + Math.min(i, 5)}T0${i}:00:00Z`),
  })),
  { user_id: "ben", event_id: "past", going_solo: false, created_at: at("2026-11-01T00:00:00Z") },
];

const follows = [
  { user_id: "ben", organizer: "Org B", created_at: at("2026-12-01T00:00:00Z") },
  // followed after the event was posted: no alert
  { user_id: "cat", organizer: "Org B", created_at: at("2026-12-07T00:00:00Z") },
];

const base = { now, profiles, events, rsvps, follows, topics: [], cities: [{ user_id: "ana", city: "Mumbai" }] };

const plan = planEmails({ ...base, sentLog: new Set() });
const of = (kind, user) => plan.filter((p) => p.kind === kind && p.user.id === user);

// Reminders
assert.equal(of("morning-of", "ana").length, 1, "ana gets a morning-of for today");
assert.equal(of("morning-of", "hal").length, 0, "hal turned reminders off");
assert.equal(plan.filter((p) => p.ref === "past").length, 0, "no reminders for past events");
assert.equal(plan.filter((p) => p.kind === "day-before").length, 7, "7 day-before reminders");
assert.deepEqual(of("day-before", "ben")[0].crew, ["Cat", "Dev", "Eve", "Fay", "Gus"], "ben's crew is the first 6");
assert.deepEqual(of("day-before", "ana")[0].crew, [], "7th solo person starts crew 2");
assert.equal(of("morning-of", "ana")[0].crew, null, "not solo → no crew section");

// Organizer alerts
assert.equal(of("organizer", "ben").length, 1, "ben follows Org B (case-insensitive)");
assert.equal(of("organizer", "cat").length, 0, "cat followed after the event was posted");

// Digest (Monday)
assert.equal(isoWeek(now), "2026-W50");
assert.deepEqual(of("digest", "ana")[0].events.map((e) => e.id), ["later"], "ana only sees Mumbai + online");
assert.ok(of("digest", "ben")[0].events.length >= 2, "no cities → everything");

// Nothing is sent twice
const sentLog = new Set(
  plan.flatMap((p) => (Array.isArray(p.ref) ? p.ref : [p.ref]).map((r) => `${p.user.id}|${p.kind}|${r}`)),
);
assert.equal(planEmails({ ...base, sentLog }).length, 0, "second run sends nothing");

// No digest on Tuesday
const tue = planEmails({ ...base, now: new Date("2026-12-08T02:30:00Z"), sentLog: new Set() });
assert.equal(tue.filter((p) => p.kind === "digest").length, 0, "digest only on Monday");

// Rendering escapes HTML and doesn't throw
const nasty = { ...of("day-before", "ben")[0], events: [{ ...events[1], title: "<script>x</script>" }] };
assert.ok(!render(nasty).html.includes("<script>x"), "titles are escaped");
for (const p of plan) render(p);

if (process.argv[2]) {
  for (const kind of ["day-before", "organizer", "digest"]) {
    writeFileSync(`${process.argv[2]}/email-${kind}.html`, render(plan.find((p) => p.kind === kind)).html);
  }
}
console.log(`✓ all email rules pass (${plan.length} emails planned)`);
