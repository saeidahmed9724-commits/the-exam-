-- ============================================================================
-- 014: automatic device detection, per browser, linked to the student.
--
-- One row per (student, browser): the browser gets a random UUID the first time
-- it opens the site and keeps it (localStorage) across network changes, IP
-- changes and reloads. Nothing is fingerprinted and nothing is recovered if the
-- browser's data is cleared: a cleared browser is simply a new browser.
--
-- The exact model is stored only when the browser really exposes it
-- (Android User-Agent Client Hints, or the UA string). iOS Safari never exposes
-- the hardware model, so those rows carry model_candidates + method
-- 'estimated' and the admin panel shows them as an estimate, never as a fact.
--
-- Writes are async and fire-and-forget from the browser; a failed report never
-- touches the exam. Reads are admin-only, behind the registrations key.
-- ============================================================================

create table if not exists public.device_sessions (
  id                 uuid primary key default gen_random_uuid(),
  student_id         uuid,
  profile_key        text not null,
  browser_id         text not null,
  manufacturer       text not null default '',
  model_exact        text,
  model_candidates   text[] not null default '{}',
  detection_method   text not null default 'unknown',
  device_type        text not null default '',
  os                 text not null default '',
  os_version         text not null default '',
  browser            text not null default '',
  browser_version    text not null default '',
  screen_w           int,
  screen_h           int,
  dpr                numeric(6,2),
  ip_first           text,
  ip_last            text,
  user_agent         text,
  first_seen         timestamptz not null default now(),
  last_seen          timestamptz not null default now(),
  session_count      int not null default 1,
  exam_count         int not null default 0,
  last_exam_id       text,
  last_exam_started  timestamptz,
  last_exam_ended    timestamptz
);
create unique index if not exists device_sessions_student_browser_uidx
  on public.device_sessions (profile_key, browser_id);
create index if not exists device_sessions_student_idx
  on public.device_sessions (student_id, last_seen desc);

alter table public.device_sessions enable row level security;
revoke all on public.device_sessions from anon, authenticated;

-- ------------------------------------------------------------------ report --
create or replace function public.device_session_report(
  p_profile_key text,
  p_browser_id text,
  p_facts jsonb,
  p_ip text default null,
  p_student_id uuid default null,
  p_new_session boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_key text := left(btrim(coalesce(p_profile_key, '')), 96);
  v_browser text := left(btrim(coalesce(p_browser_id, '')), 64);
  v_is_new boolean := false;
begin
  if v_key = '' or v_browser = '' then
    return jsonb_build_object('ok', false, 'error', 'missing_ids');
  end if;

  insert into public.device_sessions as d (
    student_id, profile_key, browser_id, manufacturer, model_exact, model_candidates,
    detection_method, device_type, os, os_version, browser, browser_version,
    screen_w, screen_h, dpr, ip_first, ip_last, user_agent
  ) values (
    p_student_id, v_key, v_browser,
    left(coalesce(p_facts->>'manufacturer',''), 64),
    nullif(left(coalesce(p_facts->>'modelExact',''), 96), ''),
    coalesce((select array_agg(left(x, 96)) from jsonb_array_elements_text(coalesce(p_facts->'modelCandidates','[]'::jsonb)) x), '{}'),
    left(coalesce(p_facts->>'detectionMethod','unknown'), 16),
    left(coalesce(p_facts->>'deviceType',''), 24),
    left(coalesce(p_facts->>'os',''), 40),
    left(coalesce(p_facts->>'osVersion',''), 24),
    left(coalesce(p_facts->>'browser',''), 40),
    left(coalesce(p_facts->>'browserVersion',''), 24),
    nullif(p_facts->>'screenW','')::int,
    nullif(p_facts->>'screenH','')::int,
    nullif(p_facts->>'dpr','')::numeric,
    left(coalesce(p_ip,''), 64),
    left(coalesce(p_ip,''), 64),
    left(coalesce(p_facts->>'userAgent',''), 400)
  )
  on conflict (profile_key, browser_id) do update set
    student_id = coalesce(excluded.student_id, d.student_id),
    manufacturer = excluded.manufacturer,
    model_exact = excluded.model_exact,
    model_candidates = excluded.model_candidates,
    detection_method = excluded.detection_method,
    device_type = excluded.device_type,
    os = excluded.os,
    os_version = excluded.os_version,
    browser = excluded.browser,
    browser_version = excluded.browser_version,
    screen_w = excluded.screen_w,
    screen_h = excluded.screen_h,
    dpr = excluded.dpr,
    ip_last = coalesce(nullif(excluded.ip_last, ''), d.ip_last),
    user_agent = excluded.user_agent,
    last_seen = now(),
    session_count = d.session_count + case when p_new_session then 1 else 0 end
  returning (xmax = 0) into v_is_new;

  return jsonb_build_object('ok', true, 'is_new', v_is_new);
end;
$fn$;
revoke all on function public.device_session_report(text, text, jsonb, text, uuid, boolean) from public;
grant execute on function public.device_session_report(text, text, jsonb, text, uuid, boolean) to anon, authenticated;

-- -------------------------------------------------------------- exam count --
create or replace function public.device_exam_report(
  p_profile_key text,
  p_browser_id text,
  p_exam_id text,
  p_phase text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
begin
  update public.device_sessions set
    exam_count = exam_count + case when p_phase = 'start' then 1 else 0 end,
    last_exam_id = left(coalesce(p_exam_id,''), 96),
    last_exam_started = case when p_phase = 'start' then now() else last_exam_started end,
    last_exam_ended = case when p_phase = 'end' then now() else last_exam_ended end,
    last_seen = now()
  where profile_key = left(coalesce(p_profile_key,''), 96)
    and browser_id = left(coalesce(p_browser_id,''), 64);
  return jsonb_build_object('ok', true);
end;
$fn$;
revoke all on function public.device_exam_report(text, text, text, text) from public;
grant execute on function public.device_exam_report(text, text, text, text) to anon, authenticated;

-- ------------------------------------------------------------ admin reader --
create or replace function public.admin_student_devices(p_key text, p_student_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_key text;
  v_rows jsonb;
  v_flags jsonb;
begin
  select value into v_key from public.private_config where key = 'registrations_key';
  if v_key is null or p_key is null or p_key <> v_key then
    perform pg_sleep(1);
    raise exception 'unauthorized';
  end if;
  if p_student_id is null then
    return jsonb_build_object('ok', false, 'error', 'no_student');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'browserId', d.browser_id,
      'manufacturer', d.manufacturer,
      'modelExact', d.model_exact,
      'modelCandidates', to_jsonb(d.model_candidates),
      'detectionMethod', d.detection_method,
      'deviceType', d.device_type,
      'os', d.os,
      'osVersion', d.os_version,
      'browser', d.browser,
      'browserVersion', d.browser_version,
      'screenW', d.screen_w,
      'screenH', d.screen_h,
      'dpr', d.dpr,
      'ipFirst', d.ip_first,
      'ipLast', d.ip_last,
      'firstSeen', d.first_seen,
      'lastSeen', d.last_seen,
      'sessionCount', d.session_count,
      'examCount', d.exam_count,
      'lastExamId', d.last_exam_id,
      'lastExamStarted', d.last_exam_started
    ) order by d.last_seen desc), '[]'::jsonb)
    into v_rows
  from public.device_sessions d
  where d.student_id = p_student_id;

  select jsonb_build_object(
    'newBrowser', exists (
      select 1 from public.device_sessions d
       where d.student_id = p_student_id and d.first_seen > now() - interval '24 hours'),
    'concurrentSessions', (
      select count(*) > 1 from public.device_sessions d
       where d.student_id = p_student_id and d.last_seen > now() - interval '30 minutes'),
    'sameExamTwoSessions', exists (
      select 1 from public.device_sessions a
        join public.device_sessions b
          on a.student_id = b.student_id and a.browser_id < b.browser_id
       where a.student_id = p_student_id
         and a.last_exam_id is not null and a.last_exam_id = b.last_exam_id),
    'sessionChangedMidExam', exists (
      select 1 from public.device_sessions a
        join public.device_sessions b
          on a.student_id = b.student_id and a.browser_id <> b.browser_id
       where a.student_id = p_student_id
         and a.last_exam_started is not null
         and a.last_exam_ended is null
         and b.last_seen > a.last_exam_started
         and b.browser_id <> a.browser_id)
  ) into v_flags;

  return jsonb_build_object('ok', true, 'sessions', v_rows, 'flags', v_flags);
end;
$fn$;
revoke all on function public.admin_student_devices(text, uuid) from public;
grant execute on function public.admin_student_devices(text, uuid) to anon, authenticated;

-- Keep the table from growing for ever: rows untouched for a year go.
create or replace function public.device_sessions_gc()
returns int
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_n int;
begin
  delete from public.device_sessions where last_seen < now() - interval '365 days';
  get diagnostics v_n = row_count;
  return v_n;
end;
$fn$;
revoke all on function public.device_sessions_gc() from public;
