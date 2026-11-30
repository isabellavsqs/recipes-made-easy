-- 009: hands-free mode (TEAM-PLAN.md feature 4, Karim).
-- Saves the OpenAI text-to-speech audio for each step, so the same text is
-- only paid for once, whoever opens it. Only adds things, so the live site
-- keeps working. Safe to run more than once.
--
-- Only our server writes here, with the Supabase secret key (which skips
-- Row Level Security). RLS is on with no policies, so logged-in users can't
-- read, add or replace rows or files themselves: they get the audio through
-- /api/step-audio, which first checks they may read the recipe.

create table if not exists public.step_audio (
  text_hash    text primary key,          -- sha256 of model + voice + the exact text read
  storage_path text not null,             -- file in the "step-audio" bucket
  model        text not null,             -- e.g. tts-1
  voice        text not null,             -- e.g. alloy
  char_count   integer not null check (char_count > 0),  -- what OpenAI billed us for
  bytes        integer not null check (bytes > 0),
  created_at   timestamptz not null default now()
);

alter table public.step_audio enable row level security;

-- A private bucket: files are never reachable by a public URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('step-audio', 'step-audio', false, 2097152, array['audio/mpeg'])
on conflict (id) do nothing;
