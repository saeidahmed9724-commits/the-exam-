-- ============================================================================
-- 001 — Lock down public.app_state
-- RUN THIS AFTER the new code is deployed and SUPABASE_SERVICE_ROLE_KEY is set
-- on Vercel (otherwise the admin panel can no longer save). Safe to re-run.
--
-- Result:
--   * Everyone (public key) can still READ app_state, except "webpush:*" rows.
--   * The public key can only WRITE the student/challenge keys listed in
--     app_state_public_writable() — the same list as services/supabaseService.ts.
--   * Nobody can DELETE with the public key.
--   * Every other key (site settings, question bank, exam config, notifications,
--     resources, calendar, quiz answers, moderation, audit log...) is written only
--     by /api/state with the service role key, after an admin token check.
--
-- Student data (profiles, visit log) is intentionally left as it is today.
-- ============================================================================

-- 1) Durable login rate-limit table (used by /api/admin via the service role)
create table if not exists public.admin_login_attempts (
  id text primary key,
  count integer not null default 0,
  reset_at timestamptz not null default now()
);
alter table public.admin_login_attempts enable row level security;
revoke all on public.admin_login_attempts from anon, authenticated;

-- 2) Keys the public key may still write
create or replace function public.app_state_public_writable(k text)
returns boolean
language sql
immutable
parallel safe
as $$
  select k is not null and (
    k in ('visitor_telemetry_log_v1', 'challenge_leaderboard_v1')
    or starts_with(k, 'student_profile::')
    or starts_with(k, 'challenge_room::')
    or starts_with(k, 'challenge_invite::')
  );
$$;

-- 3) Replace whatever policies exist on app_state with the strict set
alter table public.app_state enable row level security;

do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'app_state'
  loop
    execute format('drop policy %I on public.app_state', p.policyname);
  end loop;
end $$;

revoke all on public.app_state from anon, authenticated;
grant select, insert, update on public.app_state to anon, authenticated;

create policy app_state_read
  on public.app_state for select to anon, authenticated
  using (not starts_with(key, 'webpush:'));

create policy app_state_public_insert
  on public.app_state for insert to anon, authenticated
  with check (public.app_state_public_writable(key));

create policy app_state_public_update
  on public.app_state for update to anon, authenticated
  using (public.app_state_public_writable(key))
  with check (public.app_state_public_writable(key));

-- ---------------------------------------------------------------------------
-- Rollback (only if you must; it re-opens the table completely):
--   alter table public.app_state disable row level security;
--   grant all on public.app_state to anon, authenticated;
-- ---------------------------------------------------------------------------
