-- Multiplayer Exam Challenge (Server-Authoritative Optional Postgres Schema & RPCs)
-- Note: The frontend also works out-of-the-box via Supabase Realtime Broadcast/Presence + app_state.
-- Run this SQL in Supabase SQL Editor if you want strict Postgres-enforced room state and anti-cheat RPCs.

create table if not exists public.challenge_rooms (
  code text primary key,
  round integer not null default 1,
  host_key text not null,
  status text not null default 'LOBBY' check (status in ('LOBBY','COUNTDOWN','PLAYING','FINISHED','CLOSED')),
  max_players integer not null default 4 check (max_players between 2 and 4),
  grade text not null,
  subject_id text not null,
  lesson_filter text not null default 'ALL',
  difficulty text not null default 'medium',
  question_count integer not null default 10,
  duration_seconds integer not null default 300,
  questions_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '2 hours'),
  countdown_start_at timestamptz,
  started_at timestamptz,
  ends_at timestamptz
);

create table if not exists public.challenge_participants (
  room_code text references public.challenge_rooms(code) on delete cascade,
  profile_key text not null,
  name text not null,
  committee text not null,
  is_host boolean not null default false,
  is_online boolean not null default true,
  phase text not null default 'WAITING' check (phase in ('WAITING','READY','PLAYING','FINISHED','WITHDRAWN')),
  answered_count integer not null default 0,
  answers_json jsonb not null default '{}'::jsonb,
  score integer,
  max_score integer,
  duration_seconds integer,
  finished_at timestamptz,
  joined_at timestamptz not null default now(),
  last_heartbeat timestamptz not null default now(),
  primary key (room_code, profile_key)
);

create table if not exists public.challenge_kicks (
  room_code text references public.challenge_rooms(code) on delete cascade,
  profile_key text not null,
  kicked_at timestamptz not null default now(),
  primary key (room_code, profile_key)
);

create table if not exists public.challenge_history (
  id text primary key,
  room_code text not null,
  round integer not null default 1,
  subject_title text not null,
  grade_title text not null,
  difficulty text not null,
  standings_json jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default now()
);

-- Authoritative Server Clock RPC
create or replace function public.challenge_server_time()
returns timestamptz
language sql
stable
as $$ select now(); $$;

grant execute on function public.challenge_server_time() to anon;
