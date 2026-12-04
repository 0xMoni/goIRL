#!/usr/bin/env node
// Ingest Commudle community events (GDGs, user groups, dev communities — India,
// in-person or online) into the events table.
// Uses the public JSON API behind commudle.com/events:
//   https://json.commudle.com/api/v2/events/public?when=future&limit=N&after=<cursor>
// Usage: node scripts/ingest-commudle.mjs
//        DRY_RUN=1 node scripts/ingest-commudle.mjs   (no Supabase, prints samples)

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadDotEnv(path) {
  try {
    for (const line of readFileSync(path, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!(key in process.env)) process.env[key] = val;
    }
  } catch {}
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");
loadDotEnv(join(projectRoot, ".env.local"));

const DRY_RUN = process.env.DRY_RUN === "1";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!DRY_RUN && (!url || !serviceKey)) {
  console.error("Missing SUPABASE env vars");
  process.exit(1);
}

const UA = "Mozilla/5.0 (compatible; goirl-ingest/1.0; +https://goirl.in)";
const LIST_URL = "https://json.commudle.com/api/v2/events/public";
const PAGE_SIZE = 50;
const MAX_PAGES = 4;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(u) {
  const res = await fetch(u, {
    headers: { "user-agent": UA, accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${u}`);
  return res.json();
}

async function fetchUpcoming() {
  const all = [];
  let after = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const qs = new URLSearchParams({ when: "future", limit: String(PAGE_SIZE) });
    if (after) qs.set("after", after);
    const json = await fetchJson(`${LIST_URL}?${qs}`);
    const d = json?.data;
    if (!Array.isArray(d?.page)) throw new Error("unexpected listing shape");
    all.push(...d.page.map((p) => p.data).filter(Boolean));
    if (!d.page_info?.has_next_page) break;
    after = d.page_info.end_cursor;
    await sleep(300);
  }
  return all;
}

// --- helpers ---

function stripHtml(html) {
  return (html ?? "")
    .replace(/<(br|\/p|\/li|\/div|\/h\d)[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ndash;|&mdash;/g, "-")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function truncate(text, max = 400) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 200 ? cut.lastIndexOf(" ") : max).trim()}…`;
}

// Commudle events often have no structured location in the listing, so the
// city is inferred from the venue address, then the title, then the community
// name ("GDG Cloud New Delhi", "Build with Codex – Noida").
const CITY_KEYWORDS = [
  { regex: /\bbengaluru\b|\bbangalore\b|\bwhitefield\b|\belectronic city\b/i, city: "Bengaluru" },
  { regex: /\bhyderabad\b|\bsecunderabad\b/i, city: "Hyderabad" },
  { regex: /\bmumbai\b|\bnavi mumbai\b|\bthane\b/i, city: "Mumbai" },
  { regex: /\bnew delhi\b|\bdelhi\b|\bgurgaon\b|\bgurugram\b|\bnoida\b|\bfaridabad\b|\bghaziabad\b/i, city: "Delhi" },
  { regex: /\bpune\b/i, city: "Pune" },
  { regex: /\bchennai\b|\bmadras\b/i, city: "Chennai" },
  { regex: /\bkolkata\b|\bnew town\b/i, city: "Kolkata" },
  { regex: /\bkochi\b|\bcochin\b|\bernakulam\b/i, city: "Kochi" },
  { regex: /\bahmedabad\b|\bgandhinagar\b/i, city: "Ahmedabad" },
  { regex: /\bjaipur\b/i, city: "Jaipur" },
  { regex: /\bchandigarh\b|\bmohali\b/i, city: "Chandigarh" },
  { regex: /\bamritsar\b/i, city: "Amritsar" },
  { regex: /\bnagpur\b/i, city: "Nagpur" },
  { regex: /\bindore\b/i, city: "Indore" },
  { regex: /\bsiliguri\b/i, city: "Siliguri" },
  { regex: /\bcoimbatore\b/i, city: "Coimbatore" },
  { regex: /\bbhubaneswar\b/i, city: "Bhubaneswar" },
  { regex: /\blucknow\b/i, city: "Lucknow" },
  { regex: /\bthiruvananthapuram\b|\btrivandrum\b/i, city: "Thiruvananthapuram" },
  { regex: /\bvizag\b|\bvisakhapatnam\b/i, city: "Visakhapatnam" },
];

// Indian addresses end with "City, State PIN", and earlier parts can name other
// cities ("Bengaluru - Mumbai Hwy, Balewadi, Pune"), so take the last match.
function inferCity(...texts) {
  for (const t of texts) {
    if (!t) continue;
    let best = null;
    for (const { regex, city } of CITY_KEYWORDS) {
      const g = new RegExp(regex.source, "gi");
      for (const m of t.matchAll(g)) {
        if (!best || m.index > best.index) best = { index: m.index, city };
      }
    }
    if (best) return best.city;
  }
  return null;
}

const INDIA_TZ = /^Asia\/(Kolkata|Calcutta)$/;

const TOPIC_RULES = [
  { topic: "ai", match: /\b(ai|ml|llm|gpt|agent\w*|genai|gen ai|gemini|codex|machine learning|tensorflow|keras|jax|rag)\b/i },
  { topic: "web3", match: /\b(web3|crypto|blockchain|defi|nft|ethereum|solana)\b/i },
  { topic: "startup", match: /\b(startup|founder|vc|funding|pitch)\b/i },
  { topic: "design", match: /\b(design|figma|ux|ui)\b/i },
  { topic: "product", match: /\b(product|productmanagement)\b/i },
  { topic: "devops", match: /\b(devops|kubernetes|k8s|docker|sre|cloud|aws|gcp|azure)\b/i },
  { topic: "data", match: /\b(data|analytics|database|sql)\b/i },
  { topic: "fintech", match: /\b(fintech|payments?|stripe)\b/i },
  { topic: "security", match: /\b(security|infosec|cyber)\b/i },
  { topic: "web-dev", match: /\b(react|angular|next\.?js|frontend|fullstack|web ?dev|javascript)\b/i },
  { topic: "mobile", match: /\b(android|ios|swift|flutter|mobile|kotlin)\b/i },
  { topic: "open-source", match: /\b(open ?source|oss|linux|python|pydelhi|rust)\b/i },
  { topic: "hackathon", match: /\bhackathon\b/i },
];

function inferTopics(text) {
  const topics = new Set();
  for (const { topic, match } of TOPIC_RULES) if (match.test(text)) topics.add(topic);
  return [...topics];
}

function inferVibeTags(text) {
  const t = text.toLowerCase();
  const tags = [];
  if (/(meetup|mixer|social|networking)/.test(t)) tags.push("social-mixer", "networking-heavy");
  if (/(workshop|hands-on|build|code along|sprint|showdown)/.test(t)) tags.push("workshop", "hands-on");
  if (/(talk|panel|fireside|keynote|devfest|conference|summit|community day)/.test(t)) tags.push("talks-only");
  if (/(hackathon|competition|contest|showdown|prize)/.test(t)) tags.push("competitive", "high-energy");
  if (tags.length === 0) tags.push("networking-heavy", "chill");
  return [...new Set(tags)].slice(0, 4);
}

const iso = (s) => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

function mapRow(e) {
  const isVirtual = e.event_type === "online";
  const loc = (e.event_locations ?? [])[0] ?? {};
  const community = e.kommunity?.name?.trim() || e.kommunity_slug || "Commudle community";
  const tagNames = (e.tags ?? []).map((t) => t?.name).filter(Boolean);
  const city = isVirtual
    ? null
    : inferCity(loc.address, loc.name, e.name, community, tagNames.join(" "));
  const starts_at = iso(e.start_time);
  const ends_at = iso(e.end_time) ?? starts_at;
  const text = `${e.name} ${community} ${tagNames.join(" ")}`;
  const vibeTags = inferVibeTags(`${e.name} ${community}`);
  const body = truncate(stripHtml(e.description));
  const communitySlug = e.kommunity_slug ?? e.kommunity?.id;

  return {
    id: `commudle-${e.id}`,
    title: e.name.trim(),
    description:
      body ||
      `${e.name.trim()} by ${community}${city ? ` in ${city}` : isVirtual ? " (online)" : ""}. RSVP on Commudle for details.`,
    starts_at,
    ends_at,
    timezone: "Asia/Kolkata",
    city,
    country: "IN",
    is_virtual: isVirtual,
    register_url: `https://www.commudle.com/communities/${communitySlug}/events/${e.slug}`,
    organizer: community,
    source: "commudle",
    source_id: String(e.id),
    topics: inferTopics(text),
    cover_image: e.header_image?.url ?? e.header_image_path ?? e.kommunity?.logo_image_path?.url ?? null,
    // Commudle community events are free RSVPs; the listing has no ticket price.
    price: 0,
    is_free: true,
    tags: tagNames.length ? tagNames.slice(0, 8) : null,
    difficulty: null,
    why_attend: null,
    perks: null,
    interested_count: e.registrations_count ?? e.interested_members_count ?? 0,
    vibe_tags: vibeTags,
    audience: ["students", "early-devs", "senior-devs"],
    is_beginner_friendly: false,
    comfort_note: vibeTags.includes("social-mixer")
      ? "Community-run meetup — come alone, you'll find your people."
      : null,
    is_featured: false,
    venue: isVirtual ? null : [loc.name, loc.address].filter(Boolean).join(", ") || null,
    status: "published",
  };
}

// --- main ---

async function main() {
  console.log("Fetching Commudle upcoming events…");
  const events = await fetchUpcoming();
  console.log(`Found ${events.length} upcoming events.`);

  const now = new Date().toISOString();
  const rows = [];
  for (const e of events) {
    if (!e?.id || !e.name || !e.slug) continue;
    if (e.event_status?.name && e.event_status.name !== "open") continue;
    // Commudle is global (e.g. TFUG Islamabad). Keep India: venue mentions India,
    // or the event is scheduled in IST.
    const loc = (e.event_locations ?? [])[0];
    const india = /\bindia\b/i.test(loc?.address ?? "") || INDIA_TZ.test(e.timezone ?? "");
    if (!india) continue;
    const row = mapRow(e);
    if (!row.starts_at || row.ends_at < now) continue;
    rows.push(row);
  }
  console.log(`India events after filters: ${rows.length}`);

  if (DRY_RUN) {
    for (const r of rows) {
      console.log(`  · ${r.title} — ${r.is_virtual ? "Online" : r.city ?? "?"} — ${r.starts_at.slice(0, 10)}`);
    }
    console.log(`DRY_RUN: ${rows.length} rows (not written). Samples:`);
    console.log(JSON.stringify(rows.slice(0, 3), null, 2));
    return;
  }

  if (rows.length === 0) {
    console.log("Nothing to upsert.");
    return;
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error, count } = await admin
    .from("events")
    .upsert(rows, { onConflict: "source,source_id", count: "exact" });
  if (error) {
    console.error("Upsert failed:", error);
    process.exit(1);
  }
  console.log(`✓ Upserted ${count ?? rows.length} Commudle events`);
  for (const r of rows) {
    console.log(`  · ${r.title} — ${r.is_virtual ? "Online" : r.city ?? "?"} — ${r.starts_at.slice(0, 10)}`);
  }
}

try {
  await main();
} catch (err) {
  console.warn(`! Commudle ingest skipped: ${err?.message ?? err}`);
  process.exit(0);
}
