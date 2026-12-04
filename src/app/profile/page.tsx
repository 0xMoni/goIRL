import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, getInitials } from "@/lib/auth";
import {
  saveProfileAction,
  toggleTopicAction,
  toggleCityAction,
  toggleFollowOrganizerAction,
  togglePrefAction,
  resetCalendarLinkAction,
} from "@/lib/auth-actions";
import { CopyLinkButton } from "@/components/share-button";
import { SITE_URL } from "@/lib/ics";
import { TOPICS, CITIES } from "@/data/topics";
import { getAllEvents } from "@/lib/events";
import { EventCard } from "@/components/event-card";
import { SubmitButton } from "@/components/submit-button";
import { ToggleChip } from "@/components/toggle-chip";

export const metadata = {
  title: "Your profile · goIRL",
};

export default async function ProfilePage() {
  const session = await getSession();
  if (!session) redirect("/login?next=/profile");

  const allEvents = await getAllEvents();
  const rsvpEvents = allEvents
    .filter((e) => session.rsvps.includes(e.id))
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());

  const cityCount = session.preferredCities?.length ?? 0;
  const feedUrl = session.calendarToken
    ? `${SITE_URL}/calendar/${session.calendarToken}.ics`
    : null;
  const webcalUrl = feedUrl?.replace(/^https:/, "webcal:");
  const year = new Date().getFullYear();

  const prefRows = [
    {
      key: "emailReminders",
      label: "Event reminders",
      help: "The day before and the morning of anything you're going to.",
    },
    {
      key: "weeklyDigest",
      label: "Monday digest",
      help: "The 5 best events this week in your cities.",
    },
    {
      key: "organizerAlerts",
      label: "New from organizers you follow",
      help: "One email when someone you follow posts an event.",
    },
  ] as const;

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-10 sm:py-12">
      {/* Profile card */}
      <section className="flex items-center gap-4 border-b border-black/5 pb-8 dark:border-white/10">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-xl font-semibold text-white">
          {getInitials(session.name)}
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold tracking-tight text-black dark:text-white">
            {session.name}
          </h1>
          <p className="text-sm text-black/60 dark:text-white/60">{session.email}</p>
        </div>
      </section>

      <Link
        href="/profile/year"
        className="group mt-8 flex items-center justify-between gap-4 rounded-2xl bg-accent p-5 text-white shadow-[var(--card-shadow)] transition-transform hover:-translate-y-0.5"
      >
        <div>
          <p className="text-lg font-bold tracking-tight">Your {year} IRL</p>
          <p className="mt-0.5 text-sm text-white/80">
            Events you went to, cities, and hours spent offline.
          </p>
        </div>
        <span className="text-2xl transition-transform group-hover:translate-x-1" aria-hidden>
          ›
        </span>
      </Link>

      {/* Edit name */}
      <section className="border-b border-black/5 py-8 dark:border-white/10">
        <h2 className="mb-4 text-lg font-semibold tracking-tight text-[var(--foreground)]">
          Display name
        </h2>
        <form action={saveProfileAction} className="flex flex-col gap-3 sm:flex-row">
          <input
            name="name"
            defaultValue={session.name}
            className="flex-1 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm outline-none transition-colors focus:border-black/40 dark:border-white/15 dark:bg-white/[0.02] dark:focus:border-white/50"
          />
          <SubmitButton
            pendingLabel="Saving…"
            className="rounded-xl bg-black px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-black/85 dark:bg-white dark:text-black dark:hover:bg-white/90"
          >
            Save name
          </SubmitButton>
        </form>
      </section>

      {/* Followed topics */}
      <section className="border-b border-black/5 py-8 dark:border-white/10">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">
              Topics you follow
            </h2>
            <p className="mt-1 text-sm text-black/60 dark:text-white/60">
              Events matching these show up on your dashboard.{" "}
              {session.followedTopics.length === 0 && "Pick a few to get started."}
            </p>
          </div>
          <span className="text-xs text-black/40 dark:text-white/40">
            {session.followedTopics.length} / {TOPICS.length}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {TOPICS.map((t) => (
            <ToggleChip
              key={t.slug}
              action={toggleTopicAction}
              name="topic"
              value={t.slug}
              active={session.followedTopics.includes(t.slug)}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${t.color}`} aria-hidden />
              {t.label}
            </ToggleChip>
          ))}
        </div>
      </section>

      {/* Preferred cities */}
      <section className="border-b border-black/5 py-8 dark:border-white/10">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">
              Cities you&apos;d travel to
            </h2>
            <p className="mt-1 text-sm text-black/60 dark:text-white/60">
              Events in these cities rank higher in your feed.
            </p>
          </div>
          <span className="text-xs text-black/40 dark:text-white/40">
            {cityCount} selected
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {CITIES.filter((c) => c !== "Online").map((c) => (
            <ToggleChip
              key={c}
              action={toggleCityAction}
              name="city"
              value={c}
              active={session.preferredCities?.includes(c) ?? false}
            >
              {c}
            </ToggleChip>
          ))}
        </div>
      </section>

      {/* RSVPs */}
      <section className="py-8">
        <h2 className="mb-4 text-lg font-semibold tracking-tight text-[var(--foreground)]">
          Events you&apos;re going to
          <span className="ml-2 text-xs font-normal text-black/40 dark:text-white/40">
            {rsvpEvents.length} saved
          </span>
        </h2>

        {rsvpEvents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-black/15 p-10 text-center text-sm text-black/60 dark:border-white/15 dark:text-white/60">
            <p className="mb-2 text-base font-medium text-black dark:text-white">
              No saved events yet - start with one.
            </p>
            <p>
              <Link href="/dashboard" className="font-medium underline">
                Browse upcoming events
              </Link>{" "}
              and tap <span className="font-medium">I&apos;m going</span> on anything that catches your eye.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            {rsvpEvents.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        )}
      </section>

      {/* Calendar feed */}
      {feedUrl && webcalUrl && (
        <section className="border-t border-black/5 py-8 dark:border-white/10">
          <h2 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">
            Keep your calendar in sync
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Subscribe once and every event you mark as going shows up in your calendar, and
            disappears if you change your mind.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <a
              href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center rounded-xl bg-[var(--foreground)] px-4 py-2.5 text-sm font-semibold text-[var(--background)] transition-opacity hover:opacity-90"
            >
              Add to Google Calendar
            </a>
            <a
              href={webcalUrl}
              className="inline-flex flex-1 items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold text-[var(--foreground)] ring-1 ring-[var(--border-strong)] transition-colors hover:bg-[var(--foreground)]/[0.04]"
            >
              Add to Apple Calendar or Outlook
            </a>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="min-w-0 max-w-full">
              <CopyLinkButton url={feedUrl} />
            </div>
            <form action={resetCalendarLinkAction}>
              <SubmitButton
                pendingLabel="Resetting…"
                className="text-sm text-[var(--muted)] underline underline-offset-2 hover:text-[var(--foreground)]"
              >
                Reset link
              </SubmitButton>
            </form>
          </div>
          <p className="mt-2 text-xs text-[var(--muted)]">
            This link is private to you. If you shared it by mistake, reset it and subscribe again.
          </p>
        </section>
      )}

      {/* Organizers */}
      <section className="border-t border-black/5 py-8 dark:border-white/10">
        <h2 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">
          Organizers you follow
        </h2>
        {session.followedOrganizers.length === 0 ? (
          <p className="mt-1 text-sm text-[var(--muted)]">
            None yet. Tap <span className="font-medium">Follow</span> on any event page to hear when
            that organizer posts something new.
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm text-[var(--muted)]">Tap one to unfollow.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {session.followedOrganizers.map((o) => (
                <ToggleChip
                  key={o}
                  action={toggleFollowOrganizerAction}
                  name="organizer"
                  value={o}
                  active
                >
                  {o}
                </ToggleChip>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Emails + privacy */}
      <section className="border-t border-black/5 py-8 dark:border-white/10">
        <h2 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">Emails</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Sent to {session.email}.</p>
        <ul className="mt-4 divide-y divide-[var(--border)] rounded-2xl ring-1 ring-[var(--border)]">
          {prefRows.map((row) => (
            <li key={row.key} className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--foreground)]">{row.label}</p>
                <p className="text-[13px] text-[var(--muted)]">{row.help}</p>
              </div>
              <ToggleChip
                action={togglePrefAction}
                name="pref"
                value={row.key}
                active={session.prefs[row.key]}
              >
                {session.prefs[row.key] ? "On" : "Off"}
              </ToggleChip>
            </li>
          ))}
        </ul>

        <h2 className="mt-8 text-lg font-semibold tracking-tight text-[var(--foreground)]">Privacy</h2>
        <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl px-4 py-3.5 ring-1 ring-[var(--border)]">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--foreground)]">Show my first name on guest lists</p>
            <p className="text-[13px] text-[var(--muted)]">
              When off, you still count towards &ldquo;N going&rdquo; but your name and face stay hidden.
            </p>
          </div>
          <ToggleChip
            action={togglePrefAction}
            name="pref"
            value="showOnGuestList"
            active={session.prefs.showOnGuestList}
          >
            {session.prefs.showOnGuestList ? "On" : "Off"}
          </ToggleChip>
        </div>
      </section>
    </main>
  );
}
