#!/usr/bin/env node
// Ingest Unstop tech hackathons (India, in-person or online) into the events table.
// Listing comes from the public JSON API the unstop.com/hackathons page calls:
//   https://unstop.com/api/public/opportunity/search-result?opportunity=hackathons
// Per-hackathon details (rounds, banner, venue) from:
//   https://unstop.com/api/public/competition/<id>
// Usage: node scripts/ingest-unstop.mjs
//        DRY_RUN=1 node scripts/ingest-unstop.mjs   (no Supabase, prints samples)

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
const LISTING_URL = "https://unstop.com/api/public/opportunity/search-result";
const DETAIL_URL = "https://unstop.com/api/public/competition";
const PER_PAGE = 40;
const MAX_PAGES = 3; // ~120 open hackathons, sorted newest first
const DETAIL_DELAY_MS = 250;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(u) {
  const res = await fetch(u, {
    headers: { "user-agent": UA, accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${u}`);
  return res.json();
}

async function fetchListing() {
  const all = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const qs = new URLSearchParams({
      opportunity: "hackathons",
      oppstatus: "open",
      per_page: String(PER_PAGE),
      page: String(page),
    });
    const json = await fetchJson(`${LISTING_URL}?${qs}`);
    const d = json?.data;
    if (!Array.isArray(d?.data)) throw new Error("unexpected listing shape");
    all.push(...d.data);
    if (!d.next_page_url || page >= (d.last_page ?? 1)) break;
  }
  return all;
}

async function fetchDetail(id) {
  try {
    const json = await fetchJson(`${DETAIL_URL}/${id}`);
    return json?.data?.competition ?? null;
  } catch (err) {
    console.warn(`  ! detail ${id}: ${err.message}`);
    return null;
  }
}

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

// --- filters ---

// Unstop "hackathons" also contains finance/case/CAD contests. Tech signal is
// checked on title + workfunction + skills (Unstop's own AI-tagged fields);
// non-tech title keywords veto.
const TECH_SIGNAL =
  /\b(hack|hackathon|code|coding|coder|program+ing|developer|dev|software|web|app|apps|ai|ml|machine learning|data|cloud|cyber|ctf|security|blockchain|web3|iot|robotics?|devops|frontend|backend|full ?stack|algo\w*|agent\w*|llm|genai|gen ai|tech|innovation challenge|build\w*|prototype)\b/i;
const NON_TECH_TITLE =
  /\b(finance|financial|case study|case competition|quiz|business plan|b-?plan|marketing|mba|game theory|cad|mechanical|stock|trading|debate|essay|poster|photography|esports|bgmi|valorant)\b/i;

function techText(o) {
  return [
    o.title,
    ...(o.workfunction ?? []).map((w) => w?.name),
    ...(o.required_skills ?? []).map((s) => s?.skill_name ?? s?.skill),
  ]
    .filter(Boolean)
    .join(" ");
}

function isTech(o) {
  if (NON_TECH_TITLE.test(o.title ?? "")) return false;
  return TECH_SIGNAL.test(techText(o));
}

// Online Unstop events are overwhelmingly run by Indian colleges/companies;
// drop the few that are clearly hosted elsewhere.
const FOREIGN_SIGNAL =
  /\b(ghana|nigeria|kenya|pakistan|bangladesh|nepal|sri lanka|dubai|uae|usa|united states|canada|singapore|malaysia|indonesia|philippines|egypt|accra|lagos)\b/i;

function countryIso(o) {
  return o.address_with_country_logo?.country?.iso ?? null;
}

// --- mapping ---

const CITY_KEYWORDS = [
  { regex: /\bbengaluru\b|\bbangalore\b|\byelahanka\b|\bwhitefield\b|\belectronic city\b/i, city: "Bengaluru" },
  { regex: /\bhyderabad\b|\bsecunderabad\b/i, city: "Hyderabad" },
  { regex: /\bmumbai\b|\bnavi mumbai\b|\bthane\b|\bmatunga\b|\bandheri\b|\bpowai\b/i, city: "Mumbai" },
  { regex: /\bnew delhi\b|\bdelhi\b|\bgurgaon\b|\bgurugram\b|\bnoida\b|\bfaridabad\b|\bghaziabad\b/i, city: "Delhi" },
  { regex: /\bpune\b/i, city: "Pune" },
  { regex: /\bchennai\b|\bmadras\b/i, city: "Chennai" },
  { regex: /\bkolkata\b|\bnew town\b/i, city: "Kolkata" },
  { regex: /\bkochi\b|\bcochin\b|\bernakulam\b/i, city: "Kochi" },
];

function normalizeCity(city, address) {
  const hay = `${city ?? ""} ${address ?? ""}`;
  for (const { regex, city: canonical } of CITY_KEYWORDS) {
    if (regex.test(hay)) return canonical;
  }
  const c = (city ?? "").trim();
  return c.length >= 3 ? c : null;
}

const TOPIC_RULES = [
  { topic: "ai", match: /\b(ai|ml|llm|gpt|agent\w*|genai|gen ai|machine learning|artificial intelligence|model training)\b/i },
  { topic: "web3", match: /\b(web3|crypto|blockchain|defi|nft|ethereum|solana)\b/i },
  { topic: "fintech", match: /\b(fintech|payments?)\b/i },
  { topic: "web-dev", match: /\b(web|frontend|full ?stack|react|next\.?js)\b/i },
  { topic: "mobile", match: /\b(mobile|android|ios|flutter)\b/i },
  { topic: "design", match: /\b(design|ui|ux|figma)\b/i },
  { topic: "security", match: /\b(security|cyber|ctf|ethical hacking)\b/i },
  { topic: "data", match: /\b(data|analytics|business intelligence)\b/i },
  { topic: "devops", match: /\b(devops|cloud|infra\w*|network)\b/i },
  { topic: "open-source", match: /\b(open ?source|oss)\b/i },
];

function inferTopics(text) {
  const topics = new Set(["hackathon"]);
  for (const { topic, match } of TOPIC_RULES) if (match.test(text)) topics.add(topic);
  return [...topics];
}

const iso = (s) => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

function roundDates(detail) {
  return (detail?.rounds ?? [])
    .map((r) => (Array.isArray(r.details) ? r.details[0] : r.details) ?? {})
    .filter((d) => d.start_date && d.end_date)
    .map((d) => ({ start: iso(d.start_date), end: iso(d.end_date), title: d.title ?? "" }))
    .filter((d) => d.start && d.end)
    .sort((a, b) => a.start.localeCompare(b.start));
}

// For in-person/hybrid hackathons the IRL part is usually the final round
// ("On-Ground Final Round"); use its dates when Unstop gives multiple rounds.
// Online ones span the whole competition window.
function eventWindow(o, detail) {
  const start = iso(detail?.start_date ?? o.start_date ?? o.regnRequirements?.start_regn_dt);
  const end = iso(detail?.end_date ?? o.end_date);
  const rounds = roundDates(detail);
  if (o.region !== "online" && rounds.length > 1) {
    const last = rounds[rounds.length - 1];
    return { starts_at: last.start, ends_at: last.end };
  }
  return { starts_at: start, ends_at: end && start && end > start ? end : start };
}

function mapRow(o, detail) {
  const addr = detail?.address_with_country_logo ?? o.address_with_country_logo ?? {};
  const isVirtual = o.region === "online";
  const city = isVirtual ? null : normalizeCity(addr.city, addr.address);
  const { starts_at, ends_at } = eventWindow(o, detail);
  const organizer = o.organisation?.name?.trim() || "Unstop";
  const body = truncate(stripHtml(detail?.details ?? o.details));
  const description =
    body ||
    `${o.title.trim()} by ${organizer}${city ? ` in ${city}` : isVirtual ? " (online)" : ""}. Register on Unstop for the full brief.`;
  const cover =
    detail?.banner?.image_url ??
    detail?.banner_mobile?.image_url ??
    o.logoUrl2 ??
    detail?.logoUrl2 ??
    null;
  const isPaid = !!(o.isPaid || detail?.paid);
  const teamMin = o.regnRequirements?.min_team_size;
  const teamMax = o.regnRequirements?.max_team_size;
  return {
    id: `unstop-${o.id}`,
    title: o.title.trim(),
    description,
    starts_at,
    ends_at,
    timezone: "Asia/Kolkata",
    city,
    country: "IN",
    is_virtual: isVirtual,
    register_url: o.seo_url ?? `https://unstop.com/${o.public_url}`,
    organizer,
    source: "unstop",
    source_id: String(o.id),
    topics: inferTopics(techText(o)),
    cover_image: cover,
    price: isPaid ? null : 0,
    is_free: !isPaid,
    deadline: iso(o.regnRequirements?.end_regn_dt),
    tags: o.region === "hybrid" ? ["hybrid"] : null,
    difficulty: "intermediate",
    why_attend: null,
    perks: null,
    interested_count: o.registerCount ?? 0,
    vibe_tags: ["competitive", "high-energy", "hands-on"],
    audience: ["students", "early-devs"],
    is_beginner_friendly: false,
    comfort_note:
      teamMin && teamMin > 1
        ? `Teams of ${teamMin}${teamMax && teamMax !== teamMin ? `-${teamMax}` : ""} — form one before registering on Unstop.`
        : null,
    is_featured: false,
    venue: isVirtual ? null : addr.address || null,
    status: "published",
  };
}

// --- main ---

async function main() {
  console.log("Fetching Unstop hackathon listing…");
  const listing = await fetchListing();
  console.log(`Found ${listing.length} open hackathons.`);

  const candidates = listing.filter((o) => {
    if (!o?.id || !o.title) return false;
    if (!isTech(o)) return false;
    if (o.region === "online") return true;
    return countryIso(o) === "IN";
  });
  console.log(`Tech + India/online candidates: ${candidates.length}. Fetching details…`);

  const now = new Date().toISOString();
  const rows = [];
  for (const o of candidates) {
    const detail = await fetchDetail(o.id);
    await sleep(DETAIL_DELAY_MS);
    if (o.region === "online") {
      const text = `${o.title} ${o.organisation?.name ?? ""} ${stripHtml(detail?.details ?? o.details).slice(0, 2000)}`;
      if (FOREIGN_SIGNAL.test(text)) continue;
    }
    const row = mapRow(o, detail);
    if (!row.starts_at || !row.ends_at) continue;
    if (row.ends_at < now) continue; // upcoming / ongoing only
    // Unstop often has no real event date, only the registration window, so a
    // start in the past usually means "registration opened then". Listing those
    // would show weeks-long "Live now" events; skip them.
    if (row.starts_at < now) continue;
    rows.push(row);
  }
  console.log(`India tech hackathons after filters: ${rows.length}`);

  if (DRY_RUN) {
    for (const r of rows) {
      console.log(
        `  · ${r.title} — ${r.is_virtual ? "Online" : r.city ?? "?"} — ${r.starts_at.slice(0, 10)}`,
      );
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
  console.log(`✓ Upserted ${count ?? rows.length} Unstop events`);
  for (const r of rows) {
    console.log(
      `  · ${r.title} — ${r.is_virtual ? "Online" : r.city ?? "?"} — ${r.starts_at.slice(0, 10)}`,
    );
  }
}

try {
  await main();
} catch (err) {
  // Source down or changed shape: warn and exit cleanly so the workflow moves on.
  console.warn(`! Unstop ingest skipped: ${err?.message ?? err}`);
  process.exit(0);
}
