# goIRL

Tech events in India worth showing up to — hackathons, meetups, workshops where you'll learn something *and* meet your people. Even if you come alone.

**Live:** https://goirl-tau.vercel.app

## Features

**Find events**
- **Six sources, always fresh** — MLH, Lu.ma, Devfolio, Unstop, Meetup and Commudle, ingested every 6 hours
- **Smart filtering** — By city, topic, price, vibe tags and urgency (today, this weekend, closing soon)
- **Map view** — MapLibre GL on OpenFreeMap tiles, with clustered pins and light/dark styles
- **Event pages** — Venue map, similar events, real cover images with gradient fallbacks

**Show up**
- **Who's going** — See who else RSVP'd; cards show an "N going" count
- **Solo crews** — Going alone? Join a crew of up to 6 people who are too
- **Follow organizers** — Get alerted when they post something new
- **Reminders & digest** — Day-before and morning-of reminder emails, plus a Monday digest
- **Calendar** — Per-event .ics download, plus a personal calendar feed you can subscribe to in Google Calendar
- **Your year IRL** — A recap of every event you showed up to
- **Reviews** — Star ratings and comments on past events

**Under the hood**
- **Auth & RSVPs** — Supabase magic-link sign-in with row-level security
- **Dead-link cleanup** — Registration URLs are checked each run; events are archived only after 3 straight failures, and trusted organizers are never auto-archived
- **Admin moderation** — Approve user-submitted events and restore anything archived by mistake
- **PWA** — Installable, with offline support
- **Share** — Native share sheet, WhatsApp and X

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000.

Apply the database schema by running the files in `supabase/migrations/` in order (Supabase SQL editor or `supabase db push`).

## Environment variables

`.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
ADMIN_EMAILS=your@email.com
```

The email job also needs `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `EMAIL_FROM`.

## Background jobs

Both run on GitHub Actions and read their settings from repository secrets.

| Workflow | Schedule | What it does |
|---|---|---|
| `ingest.yml` | Every 6 hours | Pulls events from all six sources, geocodes new venues, archives dead links. A keepalive step stops GitHub from disabling the schedule after 60 quiet days. |
| `emails.yml` | Daily, 08:00 IST | Sends reminders and organizer alerts; on Mondays, the weekly digest |

Every ingest script can be run by hand, e.g. `node scripts/ingest-luma.mjs`. Set `DRY_RUN=1` to print rows without writing them.

## Stack

- **Framework:** Next.js 16 (App Router, Turbopack), React 19
- **Language:** TypeScript
- **Styling:** Tailwind CSS v4
- **Auth & database:** Supabase (PostgreSQL, magic links, RLS)
- **Maps:** MapLibre GL + OpenFreeMap
- **Email:** Nodemailer over SMTP
- **Jobs:** GitHub Actions
- **Deployment:** Vercel (Mumbai region)

## Project structure

```
src/
├── app/
│   ├── dashboard/        # Main event feed
│   ├── events/[id]/      # Event detail page (+ /ics download)
│   ├── map/              # Map view
│   ├── submit/           # User event submission
│   ├── admin/            # Moderation panel
│   ├── profile/          # RSVPs, follows, email + privacy settings
│   │   └── year/         # Your year IRL
│   ├── calendar/[token]/ # Subscribable calendar feed
│   └── unsubscribe/      # One-click email unsubscribe
├── components/           # UI components
├── lib/                  # Supabase clients, auth, ranking, .ics
└── data/                 # Topics, city coordinates
scripts/                  # Ingestion, geocoding, cleanup, emails
supabase/migrations/      # Database schema
```

## Deploy

Pushes to `main` deploy to production on Vercel. To deploy by hand:

```bash
vercel --prod
```
