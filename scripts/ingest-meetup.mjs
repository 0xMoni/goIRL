#!/usr/bin/env node
// Ingest Meetup tech events (India, in-person per metro + online by Indian groups)
// into the events table.
// Uses Meetup's public GraphQL endpoint (https://api.meetup.com/gql-ext), the same
// `recommendedEvents` query that powers meetup.com/find — no auth needed for it.
// Category 546 = "Technology".
// Usage: node scripts/ingest-meetup.mjs
//        DRY_RUN=1 node scripts/ingest-meetup.mjs   (no Supabase, prints samples)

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
const GQL_URL = "https://api.meetup.com/gql-ext";
const TECH_CATEGORY_ID = "546";
const PAGE_SIZE = 50;
const MAX_PAGES = 2; // per city
const REQUEST_DELAY_MS = 400;

const CITIES = [
  { label: "Bengaluru", lat: 12.9716, lon: 77.5946 },
  { label: "Mumbai", lat: 19.076, lon: 72.8777 },
  { label: "Delhi", lat: 28.6139, lon: 77.209 },
  { label: "Hyderabad", lat: 17.385, lon: 78.4867 },
  { label: "Pune", lat: 18.5204, lon: 73.8567 },
  { label: "Chennai", lat: 13.0827, lon: 80.2707 },
  { label: "Kolkata", lat: 22.5726, lon: 88.3639 },
];
// Centre of India for the online query; the country filter does the real work.
const INDIA_CENTRE = { lat: 20.5937, lon: 78.9629 };

const QUERY = `
query ($filter: RecommendedEventsFilter!, $first: Int, $after: String) {
  recommendedEvents(filter: $filter, first: $first, after: $after) {
    pageInfo { hasNextPage endCursor }
    edges {
      node {
        id title dateTime endTime eventType eventUrl status description
        feeSettings { amount currency required }
        venue { name address city state country lat lon }
        group { name urlname city country timezone keyGroupPhoto { highResUrl } }
        featuredEventPhoto { highResUrl }
        displayPhoto { highResUrl }
        topics { edges { node { name } } }
        rsvps { totalCount }
      }
    }
  }
}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gql(variables) {
  const res = await fetch(GQL_URL, {
    method: "POST",
    headers: { "user-agent": UA, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ query: QUERY, variables }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`gql HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(`gql error: ${json.errors[0].message}`);
  return json.data?.recommendedEvents;
}

async function fetchEvents(filter, label) {
  const out = [];
  let after = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = await gql({ filter, first: PAGE_SIZE, after });
    await sleep(REQUEST_DELAY_MS);
    if (!r) break;
    out.push(...(r.edges ?? []).map((e) => e.node).filter(Boolean));
    if (!r.pageInfo?.hasNextPage) break;
    after = r.pageInfo.endCursor;
  }
  console.log(`  ${label}: ${out.length} events`);
  return out;
}

// --- helpers ---

// Meetup descriptions are Markdown-ish (sometimes HTML). Flatten to plain text.
function toPlainText(s) {
  return (s ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\\([*_#\-\[\]()>.!])/g, "$1")
    .replace(/[*_#>`]+/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function truncate(text, max = 400) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 200 ? cut.lastIndexOf(" ") : max).trim()}…`;
}

const CITY_KEYWORDS = [
  { regex: /\bbengaluru\b|\bbangalore\b|\bwhitefield\b|\belectronic city\b/i, city: "Bengaluru" },
  { regex: /\bhyderabad\b|\bsecunderabad\b/i, city: "Hyderabad" },
  { regex: /\bmumbai\b|\bnavi mumbai\b|\bthane\b/i, city: "Mumbai" },
  { regex: /\bnew delhi\b|\bdelhi\b|\bgurgaon\b|\bgurugram\b|\bnoida\b|\bfaridabad\b|\bghaziabad\b/i, city: "Delhi" },
  { regex: /\bpune\b/i, city: "Pune" },
  { regex: /\bchennai\b|\bmadras\b/i, city: "Chennai" },
  { regex: /\bkolkata\b|\bnew town\b/i, city: "Kolkata" },
];

function kmBetween([lat1, lng1], [lat2, lng2]) {
  const rad = (d) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

// Meetup's venue city is sometimes a neighbourhood ("Rai Durg"). If it isn't a
// city we know and the venue is within 80 km of the metro we queried, use the metro.
function normalizeCity(city, address, fallback, coords) {
  const hay = `${city ?? ""} ${address ?? ""}`;
  for (const { regex, city: canonical } of CITY_KEYWORDS) {
    if (regex.test(hay)) return canonical;
  }
  const metro = CITIES.find((c) => c.label === fallback);
  if (metro && (!coords || kmBetween([metro.lat, metro.lon], coords) <= 80)) return fallback;
  const c = (city ?? "").trim();
  return c.length >= 3 ? c : fallback ?? null;
}

// Category 546 is broad ("Technology") and also returns self-help, business
// networking, EV clubs, travel… Require a concrete tech signal in the title,
// group name or Meetup topics ("Technology"/"New Technology" alone don't count),
// and drop career webinars / paid certification trainings by title.
const TECH_SIGNAL =
  /\b(ai|a\.i\.|ml|llm|gen ?ai|agent\w*|mcp|rag|machine learning|artificial intelligence|deep learning|data|database\w*|sql|postgres\w*|analytics|cloud|aws|azure|gcp|google cloud|kubernetes|k8s|docker|devops|sre|observability|grafana|kafka|software|developers?|dev|devcon|devfest|code|coding|programming|python|java|javascript|typescript|node\.?js|react|golang|rust|\.net|dot ?net|linux|open ?source|github|api|web ?dev\w*|frontend|backend|full ?stack|wordpress|android|ios|flutter|mobile (app|dev)\w*|security|cyber\w*|infosec|owasp|blockchain|web3|ethereum|bitcoin|qa|testing|test automation|robotics?|iot|embedded|hackathons?|tech talks?|engineering|architects?|saas|product management|ux|ui design|figma)\b/i;
const NON_TECH_TITLE =
  /\[paid\]|\b(scrum master|product owner|psm|pspo|job ?expo|job fair|jobs?|summer camp|interview|lpa|resume|career coaching|certification training|marketing report|seo|astrology|tarot|crypto trading|forex|stock market|real estate|mlm)\b/i;

const TOPIC_RULES = [
  { topic: "ai", match: /\b(ai|ml|llm|gpt|agent\w*|genai|machine learning|artificial intelligence|rag|deep learning|copilot|gemini|claude)\b/i },
  { topic: "web3", match: /\b(web3|crypto|blockchain|defi|nft|ethereum|solana|bitcoin)\b/i },
  { topic: "startup", match: /\b(startup|founder|vc|funding|pitch)\b/i },
  { topic: "design", match: /\b(design|figma|ux|ui)\b/i },
  { topic: "product", match: /\b(product management|product manager|product)\b/i },
  { topic: "devops", match: /\b(devops|kubernetes|k8s|docker|sre|cloud|aws|azure|gcp|platform engineering|terraform)\b/i },
  { topic: "data", match: /\b(data|analytics|sql|postgres|warehouse|dbt|spark|fabric)\b/i },
  { topic: "fintech", match: /\b(fintech|payments?)\b/i },
  { topic: "security", match: /\b(security|infosec|cyber|pentest|owasp|zero.trust)\b/i },
  { topic: "web-dev", match: /\b(react|next\.?js|frontend|fullstack|full stack|web ?dev|javascript|typescript|node\.?js)\b/i },
  { topic: "mobile", match: /\b(android|ios|swift|flutter|mobile|kotlin)\b/i },
  { topic: "open-source", match: /\b(open ?source|oss|linux|python|rust|golang)\b/i },
  { topic: "hackathon", match: /\bhackathons?\b/i },
];

function inferTopics(text) {
  const topics = new Set();
  for (const { topic, match } of TOPIC_RULES) if (match.test(text)) topics.add(topic);
  return [...topics];
}

function inferVibeTags(text) {
  const t = text.toLowerCase();
  const tags = [];
  if (/(meetup|mixer|social|networking|drinks|dinner)/.test(t)) tags.push("social-mixer", "networking-heavy");
  if (/(workshop|hands-on|hands on|build|code along|sprint|bootcamp)/.test(t)) tags.push("workshop", "hands-on");
  if (/(talk|panel|fireside|keynote|session|conference|summit)/.test(t)) tags.push("talks-only");
  if (/(hackathon|competition|contest|prize)/.test(t)) tags.push("competitive", "high-energy");
  if (tags.length === 0) tags.push("networking-heavy", "chill");
  return [...new Set(tags)].slice(0, 4);
}

const iso = (s) => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

function mapRow(e, fallbackCity) {
  const v = e.venue ?? {};
  const g = e.group ?? {};
  const isVirtual = e.eventType === "ONLINE";
  const coords = v.lat && v.lon ? [v.lat, v.lon] : null;
  const city = isVirtual ? null : normalizeCity(v.city, v.address, fallbackCity, coords);
  const topicNames = (e.topics?.edges ?? []).map((t) => t?.node?.name).filter(Boolean);
  const text = `${e.title} ${g.name ?? ""} ${topicNames.join(" ")}`;
  const vibeTags = inferVibeTags(`${e.title} ${g.name ?? ""}`);
  const fee = e.feeSettings;
  const isFree = !fee || !fee.amount;
  const starts_at = iso(e.dateTime);
  const ends_at = iso(e.endTime) ?? starts_at;
  const organizer = g.name?.trim() || "Meetup group";
  const body = truncate(toPlainText(e.description));
  const hasCoords = !isVirtual && v.lat && v.lon && !(v.lat === 0 && v.lon === 0);

  return {
    id: `meetup-${e.id}`,
    title: e.title.trim(),
    description:
      body ||
      `${e.title.trim()} by ${organizer}${city ? ` in ${city}` : isVirtual ? " (online)" : ""}. RSVP on Meetup for details.`,
    starts_at,
    ends_at,
    timezone: g.timezone ?? "Asia/Kolkata",
    city,
    country: "IN",
    is_virtual: isVirtual,
    register_url: e.eventUrl,
    organizer,
    source: "meetup",
    source_id: String(e.id),
    topics: inferTopics(text),
    cover_image:
      e.featuredEventPhoto?.highResUrl ?? e.displayPhoto?.highResUrl ?? g.keyGroupPhoto?.highResUrl ?? null,
    price: isFree ? 0 : fee.amount,
    is_free: isFree,
    tags: e.eventType === "HYBRID" ? ["hybrid"] : null,
    difficulty: null,
    why_attend: null,
    perks: null,
    interested_count: e.rsvps?.totalCount ?? 0,
    vibe_tags: vibeTags,
    audience: ["early-devs", "senior-devs", "everyone"],
    is_beginner_friendly: false,
    comfort_note: vibeTags.includes("social-mixer")
      ? "Community meetup — come alone, you'll find your people."
      : null,
    is_featured: false,
    lat: hasCoords ? v.lat : null,
    lng: hasCoords ? v.lon : null,
    venue: isVirtual ? null : [v.name, v.address].filter(Boolean).join(", ") || null,
    status: "published",
  };
}

function isIndia(e) {
  const vc = (e.venue?.country ?? "").toLowerCase();
  const gc = (e.group?.country ?? "").toLowerCase();
  if (e.eventType === "ONLINE") return gc === "in";
  return vc ? vc === "in" : gc === "in";
}

// --- main ---

async function main() {
  const byId = new Map();
  const now = new Date().toISOString();
  let fetched = 0;

  const consider = (events, fallbackCity) => {
    fetched += events.length;
    for (const e of events) {
      if (!e?.id || !e.title || !e.eventUrl) continue;
      if (e.status && e.status !== "ACTIVE") continue;
      if (!isIndia(e)) continue;
      if (NON_TECH_TITLE.test(e.title)) continue;
      const topicNames = (e.topics?.edges ?? []).map((t) => t?.node?.name).join(" ");
      if (!TECH_SIGNAL.test(`${e.title} ${e.group?.name ?? ""} ${topicNames}`)) continue;
      const row = mapRow(e, fallbackCity);
      if (!row.starts_at || row.ends_at < now) continue;
      if (!byId.has(row.id)) byId.set(row.id, row); // dedupe across cities
    }
  };

  console.log("Fetching Meetup tech events…");
  for (const { label, lat, lon } of CITIES) {
    try {
      const events = await fetchEvents(
        { lat, lon, radius: 50, topicCategoryId: TECH_CATEGORY_ID, eventType: "PHYSICAL" },
        label,
      );
      consider(events, label);
    } catch (err) {
      console.warn(`  ! ${label}: ${err.message}`);
    }
  }
  try {
    const online = await fetchEvents(
      { ...INDIA_CENTRE, country: "in", topicCategoryId: TECH_CATEGORY_ID, eventType: "ONLINE" },
      "Online (India groups)",
    );
    consider(online, null);
  } catch (err) {
    console.warn(`  ! online: ${err.message}`);
  }

  if (fetched === 0) throw new Error("no events returned from Meetup (source down or API changed)");

  const rows = [...byId.values()];
  console.log(`Fetched ${fetched} event refs; ${rows.length} unique upcoming India tech events.`);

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
  console.log(`✓ Upserted ${count ?? rows.length} Meetup events`);
  const byCity = rows.reduce((acc, r) => {
    const k = r.is_virtual ? "Online" : r.city ?? "?";
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});
  console.log("  by city:", byCity);
}

try {
  await main();
} catch (err) {
  console.warn(`! Meetup ingest skipped: ${err?.message ?? err}`);
  process.exit(0);
}
