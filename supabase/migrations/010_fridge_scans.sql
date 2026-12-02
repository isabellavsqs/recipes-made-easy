-- 010: fridge photo recognition (TEAM-PLAN.md feature 3, Austin).
-- Saves the list of foods from each user's latest photo scan, so they can
-- use it again without sending the photos to Gemini again. One row per user:
-- a new scan replaces the old one. The photos themselves are never saved.
-- Only adds a table, so the live site keeps working. Safe to run more than
-- once.

create table if not exists public.fridge_scans (
  user_id    uuid primary key references public.users (id) on delete cascade,
  foods      text[] not null check (cardinality(foods) between 1 and 30),
  scanned_at timestamptz not null default now()
);

-- Row Level Security: only the user it belongs to can read or change it.
alter table public.fridge_scans enable row level security;

drop policy if exists "Own fridge scan" on public.fridge_scans;
create policy "Own fridge scan" on public.fridge_scans for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
