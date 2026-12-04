// Email HTML. Table layout + inline styles, because email clients ignore
// most of CSS. Colours match the site: violet accent, saffron highlight.

import { firstName } from "./email-plan.mjs";

export const SITE = "https://goirl-tau.vercel.app";
const ACCENT = "#6d28d9";
const SAFFRON = "#b45309";
const INK = "#1a1526";
const MUTED = "#6b6478";
const BG = "#f7f5fa";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function when(e) {
  const tz = e.timezone || "Asia/Kolkata";
  const d = new Date(e.starts_at);
  const day = new Intl.DateTimeFormat("en-IN", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true })
    .format(d)
    .replace(":00", "")
    .toLowerCase();
  return `${day}, ${time}`;
}

const place = (e) => (e.is_virtual ? "Online" : [e.venue, e.city].filter(Boolean).join(", ") || "Venue TBA");

function eventRow(e) {
  const img = e.cover_image
    ? `<td width="88" valign="top" style="padding:0 16px 0 0"><img src="${esc(e.cover_image)}" width="88" height="88" alt="" style="display:block;width:88px;height:88px;object-fit:cover;border-radius:12px;background:#eee"></td>`
    : "";
  return `
  <tr><td style="padding:14px 0;border-top:1px solid #ebe7f2">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${img}
      <td valign="top">
        <p style="margin:0;font-size:13px;font-weight:600;color:${SAFFRON}">${esc(when(e))}</p>
        <a href="${SITE}/events/${encodeURIComponent(e.id)}" style="display:block;margin:4px 0 0;font-size:16px;font-weight:700;line-height:1.3;color:${INK};text-decoration:none">${esc(e.title)}</a>
        <p style="margin:4px 0 0;font-size:13px;color:${MUTED}">${esc(place(e))} / ${esc(e.organizer)}</p>
      </td>
    </tr></table>
  </td></tr>`;
}

function button(href, label) {
  return `<a href="${href}" style="display:inline-block;margin-top:20px;padding:12px 20px;border-radius:12px;background:${ACCENT};color:#fff;font-size:14px;font-weight:600;text-decoration:none">${esc(label)}</a>`;
}

function layout({ preheader, body, unsubUrl, unsubLabel }) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:${BG};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${INK}">
<span style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG}"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
    <tr><td style="padding:0 4px 16px;font-size:17px;font-weight:700;color:${INK}">go<span style="color:${ACCENT}">IRL</span></td></tr>
    <tr><td style="background:#fff;border-radius:20px;padding:28px 24px">${body}</td></tr>
    <tr><td style="padding:16px 4px;font-size:12px;line-height:1.5;color:${MUTED}">
      Log off. Show up.<br>
      <a href="${unsubUrl}" style="color:${MUTED}">${esc(unsubLabel)}</a> · <a href="${SITE}/profile" style="color:${MUTED}">Email settings</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}

const h1 = (t) => `<h1 style="margin:0;font-size:24px;line-height:1.2;font-weight:800;letter-spacing:-0.02em">${t}</h1>`;
const p = (t) => `<p style="margin:10px 0 0;font-size:15px;line-height:1.5;color:${INK}">${t}</p>`;

function unsub(user, kind) {
  return `${SITE}/unsubscribe?t=${encodeURIComponent(user.email_token)}&k=${kind}`;
}

/** @returns {{ subject, html, text, unsubUrl }} */
export function render(item) {
  const { user, kind, events } = item;
  const hi = firstName(user.name) ? `Hi ${esc(firstName(user.name))},` : "Hi,";

  if (kind === "day-before" || kind === "morning-of") {
    const e = events[0];
    const unsubUrl = unsub(user, "reminders");
    const crewLine =
      item.crew === null
        ? ""
        : item.crew.length > 0
          ? p(`You're going solo with <b>${esc(item.crew.join(", "))}</b>. Meet at the registration desk 15 minutes before it starts and walk in together.`)
          : p("You're going solo. Nobody else has joined your crew yet, but most people at these go alone too. Say hi to whoever's next to you in the queue.");
    const subject = kind === "morning-of" ? `Today: ${e.title}` : `Tomorrow: ${e.title}`;
    const body =
      h1(kind === "morning-of" ? "It's today." : "It's tomorrow.") +
      p(`${hi} you said you're going to <b>${esc(e.title)}</b>.`) +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px">${eventRow(e)}</table>` +
      crewLine +
      button(`${SITE}/events/${encodeURIComponent(e.id)}`, "See event details") +
      p(`<span style="font-size:13px;color:${MUTED}">Can't make it anymore? Untick "I'm going" on the event page so your spot in the crew goes to someone else.</span>`);
    return {
      subject,
      unsubUrl,
      html: layout({ preheader: `${when(e)} at ${place(e)}`, body, unsubUrl, unsubLabel: "Stop reminders" }),
      text: `${subject}\n${when(e)}, ${place(e)}\n${SITE}/events/${e.id}\n${item.crew?.length ? `Your solo crew: ${item.crew.join(", ")}. Meet at the registration desk 15 minutes before.\n` : ""}\nStop reminders: ${unsubUrl}`,
    };
  }

  if (kind === "organizer") {
    const orgs = [...new Set(events.map((e) => e.organizer))];
    const unsubUrl = unsub(user, "organizers");
    const subject =
      events.length === 1 ? `New from ${events[0].organizer}: ${events[0].title}` : `New events from ${orgs.slice(0, 2).join(" and ")}${orgs.length > 2 ? " and others" : ""}`;
    const body =
      h1(events.length === 1 ? "Just announced." : `${events.length} new events.`) +
      p(`${hi} ${orgs.length === 1 ? esc(orgs[0]) + " just posted" : "organizers you follow just posted"} ${events.length === 1 ? "a new event" : "new events"}.`) +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px">${events.map(eventRow).join("")}</table>` +
      button(`${SITE}/events/${encodeURIComponent(events[0].id)}`, events.length === 1 ? "See the event" : "See the first one");
    return {
      subject,
      unsubUrl,
      html: layout({ preheader: events.map((e) => e.title).join(" · "), body, unsubUrl, unsubLabel: "Stop organizer alerts" }),
      text: `${subject}\n\n${events.map((e) => `${e.title}\n${when(e)}, ${place(e)}\n${SITE}/events/${e.id}`).join("\n\n")}\n\nStop organizer alerts: ${unsubUrl}`,
    };
  }

  // digest
  const unsubUrl = unsub(user, "digest");
  const where = item.cities?.length ? item.cities.slice(0, 3).join(", ") : "India";
  const subject = `This week in ${where}: ${events[0].title}${events.length > 1 ? ` and ${events.length - 1} more` : ""}`;
  const body =
    h1(`This week in ${esc(where)}`) +
    p(`${hi} here ${events.length === 1 ? "is the one event" : `are ${events.length} events`} worth leaving the house for.`) +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px">${events.map(eventRow).join("")}</table>` +
    button(`${SITE}/dashboard`, "See everything this week") +
    (item.cities?.length ? "" : p(`<span style="font-size:13px;color:${MUTED}">Pick your cities on your <a href="${SITE}/profile" style="color:${ACCENT}">profile</a> to make this local.</span>`));
  return {
    subject,
    unsubUrl,
    html: layout({ preheader: events.map((e) => e.title).join(" · "), body, unsubUrl, unsubLabel: "Stop the Monday digest" }),
    text: `${subject}\n\n${events.map((e) => `${e.title}\n${when(e)}, ${place(e)}\n${SITE}/events/${e.id}`).join("\n\n")}\n\nStop the digest: ${unsubUrl}`,
  };
}
