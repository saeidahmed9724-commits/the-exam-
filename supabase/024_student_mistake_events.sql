-- Run once in the Supabase SQL Editor BEFORE enabling the sync UI.
-- Data is encrypted client-side. Neither anon nor authenticated users
-- may read or write this table through the public Supabase API.
create table if not exists public.student_mistake_events (
  vault_id text not null,
  event_id uuid not null,
  ciphertext text not null,
  iv text not null,
  created_at timestamptz not null default now(),
  primary key (vault_id, event_id),
  constraint vault_id_hex check (vault_id ~ '^[0-9a-f]{64}$'),
  constraint cipher_size check (length(ciphertext) between 24 and 16000),
  constraint iv_size check (length(iv) between 16 and 40)
);
create index if not exists student_mistake_events_created
  on public.student_mistake_events(vault_id, created_at, event_id);
alter table public.student_mistake_events enable row level security;
revoke all on public.student_mistake_events from public, anon, authenticated;
grant select, insert on public.student_mistake_events to service_role;
-- Deliberately no RLS allow policies. /api/mistakes uses service role only.
