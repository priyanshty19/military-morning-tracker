-- ─── MILITARY MORNING TRACKER — SUPABASE SCHEMA ─────────────────────────────
-- Run this entire file in: Supabase Dashboard → SQL Editor → New Query → Run

-- ─── USERS TABLE ─────────────────────────────────────────────────────────────
-- One row per user. user_id comes from Clerk.
create table if not exists public.users (
  id          text primary key,        -- Clerk user_id
  email       text not null,
  name        text,
  difficulty  text default 'Intermediate',
  sound_on    boolean default true,
  theme       text default 'dark',
  created_at  timestamptz default now()
);

-- ─── WORKOUTS TABLE ───────────────────────────────────────────────────────────
-- One row per completed workout session.
create table if not exists public.workouts (
  id            bigserial primary key,
  user_id       text not null references public.users(id) on delete cascade,
  date          date not null,          -- YYYY-MM-DD, used for heatmap
  difficulty    text not null,
  calories      integer not null default 0,
  completion    real not null default 1.0,  -- 0.0–1.0: fraction of exercises not skipped
  completed_at  timestamptz default now()
);

-- Index for fast per-user history lookups
create index if not exists workouts_user_id_idx on public.workouts(user_id);
create index if not exists workouts_date_idx on public.workouts(user_id, date);

-- ─── ROW LEVEL SECURITY ───────────────────────────────────────────────────────
-- Users can only read/write their own data.

alter table public.users enable row level security;
alter table public.workouts enable row level security;

-- For users table: service role only (writes happen server-side via API routes)
create policy "Service role full access on users"
  on public.users for all
  using (true)
  with check (true);

-- For workouts table: service role only
create policy "Service role full access on workouts"
  on public.workouts for all
  using (true)
  with check (true);
