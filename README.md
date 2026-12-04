# goIRL

Tech events in India worth showing up to — hackathons, meetups, workshops where you'll learn something *and* meet your people. Even if you come alone.

**Live:** https://goirl-tau.vercel.app

## Features

- 🎯 **Curated events** — Hackathons, meetups, and workshops across India
- 🔐 **Auth & RSVPs** — Supabase authentication with magic links, save events you're attending
- 🗺️ **3D map view** — MapLibre GL with venue markers and city navigation
- ✨ **Smart filtering** — By city, topic, price, vibe tags, and urgency signals
- 📱 **Mobile-first** — Responsive design with dark mode
- 🤖 **Auto-ingestion** — Every 6 hours, pulls events from MLH, Lu.ma, Devfolio, Unstop, Meetup and Commudle, geocodes venues, and archives events whose registration links have died
- 👋 **Show up together** — See who's going, join a solo crew if you're coming alone, follow organizers
- ✉️ **Emails** — Day-before and morning-of reminders, new-event alerts from followed organizers, and a Monday digest (one-click unsubscribe)
- 🗓️ **Calendar feed** — A private, subscribable calendar of everything you RSVP'd to
- 📊 **Year page** — Your year of showing up, at `/profile/year`
- ⭐ **Past events & reviews** — Rate events you went to
- 📲 **PWA** — Installable, with offline support
- 👨‍💼 **Admin moderation** — Review and approve user-submitted events
- 🎨 **Dynamic covers** — Real event images with gradient fallbacks for missing covers
- 📅 **Calendar export** — Add events to Google Calendar (.ics)
- 🔗 **Share** — WhatsApp and Twitter share buttons

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Stack

- **Framework:** Next.js 16 (App Router, Turbopack)
- **Language:** TypeScript
- **Styling:** Tailwind CSS v4
- **Auth:** Supabase (magic links)
- **Database:** Supabase (PostgreSQL)
- **Maps:** MapLibre GL
- **Deployment:** Vercel
- **Email:** Nodemailer over SMTP (GitHub Actions cron)
- **Data sources:** MLH, Lu.ma, Devfolio, Unstop, Meetup, Commudle

## Project structure

```
src/
├── app/              # Next.js app router pages
│   ├── dashboard/    # Main event feed
│   ├── events/[id]/  # Event detail page
│   ├── map/          # 3D map view
│   ├── submit/       # User event submission
│   ├── admin/        # Admin moderation panel
│   └── profile/      # User profile & RSVPs
├── components/       # Reusable UI components
├── lib/              # Utils, auth, ranking logic
└── data/             # Event data, topics, city coords
scripts/              # Ingestion, geocoding, cleanup and email jobs (run by GitHub Actions)
supabase/migrations/  # Database schema, applied in order
.github/workflows/    # CI, 6-hourly ingestion, daily emails
```

## Environment variables

Create `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
ADMIN_EMAILS=your@email.com
```

## Database

Run each file in `supabase/migrations/` in order (0001 → 0005) in the Supabase SQL editor. They're safe to re-run. See [MIGRATION.md](MIGRATION.md).

## Scheduled jobs (GitHub Actions)

| Workflow | When | Secrets it needs |
| --- | --- | --- |
| `ingest.yml` | Every 6 hours | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| `emails.yml` | 08:00 IST daily (digest on Mondays) | the two above, plus `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` |
| `ci.yml` | Every PR and push to `main` | none |

Until the SMTP secrets are set, the email job logs "Email isn't set up yet" and sends nothing. To preview without sending, run **Actions → Emails → Run workflow** with `dry_run` ticked, or locally:

```bash
DRY_RUN=1 node scripts/send-emails.mjs
```

## Deploy on Vercel

```bash
vercel --prod
```
