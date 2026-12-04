#!/usr/bin/env node
// Daily email job (runs at 08:00 IST from .github/workflows/emails.yml):
//   - reminders the day before and the morning of events people RSVP'd to
//   - one alert when an organizer someone follows posts a new event
//   - the Monday digest of the week's best events in their cities
// Every sent email is recorded in email_log, so re-running never double-sends.
//
// Env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//      SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM
//      DRY_RUN=1      print what would be sent, send nothing, log nothing
//      FORCE_DIGEST=1 send the digest even if it isn't Monday

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { planEmails } from "./lib/email-plan.mjs";
import { render } from "./lib/email-templates.mjs";

function loadDotEnv(path) {
  try {
    for (const line of readFileSync(path, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      if (!(key in process.env)) process.env[key] = trimmed.slice(eq + 1).trim();
    }
  } catch {}
}

const __dirname = dirname(fileURLToPath(import.meta.url));
loadDotEnv(join(__dirname, "..", ".env.local"));

const DRY_RUN = process.env.DRY_RUN === "1";
const FORCE_DIGEST = process.env.FORCE_DIGEST === "1";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing SUPABASE env vars");
  process.exit(1);
}

const smtpReady = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "EMAIL_FROM"].every((k) => process.env[k]);
if (!smtpReady && !DRY_RUN) {
  console.warn("⚠️  Email isn't set up yet (SMTP_HOST, SMTP_USER, SMTP_PASS, EMAIL_FROM). Nothing sent.");
  process.exit(0);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

async function all(table, columns, apply = (q) => q) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await apply(supabase.from(table).select(columns)).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

const now = new Date();
const day = 86400000;
const EVENT_COLS =
  "id, title, starts_at, ends_at, timezone, city, is_virtual, venue, organizer, cover_image, topics, is_featured, created_at, register_url";

const [profiles, soonEvents, newEvents, follows, topics, cities, logRows] = await Promise.all([
  all("profiles", "id, email, name, email_reminders, weekly_digest, organizer_alerts, email_token"),
  all("events", EVENT_COLS, (q) =>
    q.eq("status", "published")
      .gte("starts_at", new Date(now - day).toISOString())
      .lte("starts_at", new Date(+now + 8 * day).toISOString()),
  ),
  all("events", EVENT_COLS, (q) =>
    q.eq("status", "published").gte("created_at", new Date(now - 2 * day).toISOString()),
  ),
  all("followed_organizers", "user_id, organizer, created_at"),
  all("followed_topics", "user_id, topic"),
  all("preferred_cities", "user_id, city"),
  all("email_log", "user_id, kind, ref", (q) => q.gte("sent_at", new Date(now - 30 * day).toISOString())),
]);

const events = [...new Map([...soonEvents, ...newEvents].map((e) => [e.id, e])).values()];
const rsvps = [];
const ids = events.map((e) => e.id);
for (let i = 0; i < ids.length; i += 200) {
  rsvps.push(
    ...(await all("rsvps", "user_id, event_id, going_solo, created_at", (q) => q.in("event_id", ids.slice(i, i + 200)))),
  );
}

const sentLog = new Set(logRows.map((r) => `${r.user_id}|${r.kind}|${r.ref}`));
const plan = planEmails({ now, profiles, events, rsvps, follows, topics, cities, sentLog, forceDigest: FORCE_DIGEST });

console.log(
  `📬 ${profiles.length} people, ${events.length} events in range, ${rsvps.length} RSVPs → ${plan.length} emails to send`,
);

const transport = smtpReady
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      pool: true,
      maxMessages: 100,
    })
  : null;

let sentCount = 0;
let failed = 0;
for (const item of plan) {
  const mail = render(item);
  const refs = Array.isArray(item.ref) ? item.ref : [item.ref];
  if (DRY_RUN) {
    console.log(`  [dry run] ${item.kind.padEnd(10)} → user ${item.user.id.slice(0, 8)}: ${mail.subject}`);
    continue;
  }
  try {
    await transport.sendMail({
      from: process.env.EMAIL_FROM,
      to: item.user.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      headers: { "List-Unsubscribe": `<${mail.unsubUrl}>` },
    });
    const { error } = await supabase
      .from("email_log")
      .upsert(refs.map((ref) => ({ user_id: item.user.id, kind: item.kind, ref })), { ignoreDuplicates: true });
    if (error) console.warn(`  ⚠️  Sent but couldn't log ${item.kind} for ${item.user.id}: ${error.message}`);
    sentCount++;
    console.log(`  ✓ ${item.kind}`);
  } catch (err) {
    failed++;
    console.warn(`  ✗ ${item.kind} to user ${item.user.id}: ${err.message}`);
  }
}

transport?.close();
console.log(DRY_RUN ? "✓ Dry run, nothing sent." : `✓ Sent ${sentCount}, failed ${failed}.`);
if (failed > 0 && sentCount === 0) process.exit(1);
