-- goIRL "show up" features: who's going, solo crews, reminders, digest,
-- calendar feed, organizer follows. Safe to run more than once.

-- ============================================================
-- profiles: email preferences + private tokens
-- ============================================================
alter table public.profiles
  add column if not exists show_on_guest_list boolean not null default true,
  add column if not exists email_reminders boolean not null default true,
  add column if not exists weekly_digest boolean not null default true,
  add column if not exists organizer_alerts boolean not null default true,
  -- Secret for the subscribable calendar URL. Rotating it revokes old links.
  add column if not exists calendar_token uuid not null default gen_random_uuid(),
  -- Secret for one-click unsubscribe links in emails.
  add column if not exists email_token uuid not null default gen_random_uuid();

create unique index if not exists profiles_calendar_token_idx on public.profiles (calendar_token);
create unique index if not exists profiles_email_token_idx on public.profiles (email_token);

-- ============================================================
-- rsvps: "I'm going alone"
-- ============================================================
alter table public.rsvps
  add column if not exists going_solo boolean not null default false;

drop policy if exists "rsvps updatable by owner" on public.rsvps;
create policy "rsvps updatable by owner"
  on public.rsvps for update using (auth.uid() = user_id);

create index if not exists rsvps_event_idx on public.rsvps (event_id, created_at);

-- ============================================================
-- followed_organizers
-- ============================================================
create table if not exists public.followed_organizers (
  user_id uuid not null references auth.users(id) on delete cascade,
  organizer text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, organizer)
);

alter table public.followed_organizers enable row level security;

drop policy if exists "followed_organizers readable by owner" on public.followed_organizers;
create policy "followed_organizers readable by owner"
  on public.followed_organizers for select using (auth.uid() = user_id);
drop policy if exists "followed_organizers insertable by owner" on public.followed_organizers;
create policy "followed_organizers insertable by owner"
  on public.followed_organizers for insert with check (auth.uid() = user_id);
drop policy if exists "followed_organizers deletable by owner" on public.followed_organizers;
create policy "followed_organizers deletable by owner"
  on public.followed_organizers for delete using (auth.uid() = user_id);

-- ============================================================
-- email_log: one row per email sent, so nothing is sent twice.
-- Only the service role (the email job) touches it.
-- ============================================================
create table if not exists public.email_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,          -- 'day-before' | 'morning-of' | 'digest' | 'organizer'
  ref text not null,           -- event id, or ISO week for the digest
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);

alter table public.email_log enable row level security;

-- ============================================================
-- Who's going. Profiles are private, so these functions expose only a
-- first name and initials, and only for people who left
-- show_on_guest_list on.
-- ============================================================
create or replace function public.event_guest_list(p_event_id text)
returns table (first_name text, total bigint)
language sql
stable
security definer
set search_path = public
as $$
  with going as (
    select r.created_at, p.name, p.show_on_guest_list
    from rsvps r
    join profiles p on p.id = r.user_id
    where r.event_id = p_event_id
  )
  select
    split_part(trim(g.name), ' ', 1) as first_name,
    (select count(*) from going) as total
  from going g
  where g.show_on_guest_list and coalesce(trim(g.name), '') <> ''
  order by g.created_at
  limit 8;
$$;

-- Count only, for event lists.
create or replace function public.event_going_counts(p_event_ids text[])
returns table (event_id text, total bigint)
language sql
stable
security definer
set search_path = public
as $$
  select r.event_id, count(*) from rsvps r
  where r.event_id = any(p_event_ids)
  group by r.event_id;
$$;

-- Solo crew: people going alone to the same event are put in crews of up
-- to 6, in RSVP order. You only see your own crew, and only if you are
-- going solo yourself.
create or replace function public.my_solo_crew(p_event_id text)
returns table (first_name text, is_me boolean, crew_number int, solo_total bigint)
language sql
stable
security definer
set search_path = public
as $$
  with solo as (
    select r.user_id, p.name,
           (row_number() over (order by r.created_at, r.user_id) - 1) / 6 as crew,
           count(*) over () as solo_total
    from rsvps r
    join profiles p on p.id = r.user_id
    where r.event_id = p_event_id and r.going_solo
  ),
  me as (select crew from solo where user_id = auth.uid())
  select split_part(trim(s.name), ' ', 1), s.user_id = auth.uid(), (s.crew + 1)::int, s.solo_total
  from solo s, me
  where s.crew = me.crew
  order by s.user_id = auth.uid() desc, s.name;
$$;

revoke all on function public.event_guest_list(text) from public;
revoke all on function public.event_going_counts(text[]) from public;
revoke all on function public.my_solo_crew(text) from public;
grant execute on function public.event_guest_list(text) to anon, authenticated;
grant execute on function public.event_going_counts(text[]) to anon, authenticated;
grant execute on function public.my_solo_crew(text) to authenticated;
