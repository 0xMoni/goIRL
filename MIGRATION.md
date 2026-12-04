# Database migrations

Run these in order in the Supabase SQL editor (**SQL Editor → New query**, paste the file, **Run**). Every file is safe to run more than once.

| File | What it adds |
| --- | --- |
| `0001_init.sql` | Profiles, events, RSVPs, followed topics, preferred cities, pending submissions and row-level security |
| `0002_geocode_cache.sql` | Cache of OpenStreetMap lookups, so ingestion doesn't re-geocode |
| `0003_url_verification.sql` | 3-strike dead-link tracking and the protected-organizer flag |
| `0004_reviews.sql` | Reviews and ratings for past events |
| `0005_show_up.sql` | Email preferences and private tokens on profiles, RSVP updates, followed organizers, the email log, and the `event_guest_list`, `event_going_counts` and `my_solo_crew` functions |

## Check that 0005 is applied

```sql
select to_regclass('public.followed_organizers') as follows,
       to_regclass('public.email_log')           as email_log,
       to_regprocedure('public.event_going_counts(text[])') as going_counts;
```

All three columns should be non-null. If any are null, run `0005_show_up.sql`.

## Notes on 0003 (URL verification)

- Events only get archived after 3 consecutive failed link checks; the count resets when the link recovers.
- High-value organizers (Figma, Google, Meta, …) are flagged `needs_manual_review` and never auto-archived.
- `/admin?tab=archived` lists events archived in the last 7 days, with a **Restore** button for false positives.
