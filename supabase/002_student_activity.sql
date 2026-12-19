-- ============================================================================
-- EXAM COMMUNITY — per-student activity trail (خطوات الطالب داخل الموقع)
-- Run once in Supabase Dashboard -> SQL Editor. Idempotent / safe re-run.
--
-- Every meaningful step a student takes in the site (opening the site, opening a
-- subject, starting an exam, finishing it with a score, moving between pages,
-- opening the quiz bank / challenge hub / profile) lands here with a server
-- timestamp. The private registrations dashboard reads it with the same
-- unguessable key that guards admin_registrations.
-- ============================================================================

create table if not exists public.student_activity (
  id bigserial primary key,
  student_id uuid references public.students(id) on delete cascade,
  student_name text not null default '',
  committee text not null default '',
  session_id text,
  kind text not null,
  subject text,
  label text not null default '',
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists student_activity_student_idx
  on public.student_activity (student_id, created_at desc);
create index if not exists student_activity_created_idx
  on public.student_activity (created_at desc);

alter table public.student_activity enable row level security;
revoke all on public.student_activity from anon, authenticated;

-- Called by the site on every step. Writes only; no reads for students.
create or replace function public.log_student_activity(
  p_student_id uuid,
  p_kind text,
  p_subject text default null,
  p_label text default null,
  p_detail jsonb default '{}'::jsonb,
  p_session text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_kind text := left(btrim(coalesce(p_kind, '')), 40);
  v_name text;
  v_comm text;
begin
  if p_student_id is null or v_kind = '' then
    return;
  end if;

  select s.name, s.committee into v_name, v_comm
    from public.students s
   where s.id = p_student_id;

  if v_name is null then
    return;
  end if;

  insert into public.student_activity
    (student_id, student_name, committee, session_id, kind, subject, label, detail)
  values
    (p_student_id,
     v_name,
     v_comm,
     left(coalesce(p_session, ''), 60),
     v_kind,
     nullif(left(coalesce(p_subject, ''), 60), ''),
     left(coalesce(p_label, ''), 200),
     coalesce(p_detail, '{}'::jsonb));
end;
$fn$;

revoke all on function public.log_student_activity(uuid, text, text, text, jsonb, text) from public;
grant execute on function public.log_student_activity(uuid, text, text, text, jsonb, text) to anon;

-- Private dashboard read: same key as admin_registrations, one student's trail.
create or replace function public.admin_student_activity(
  p_key text,
  p_name text,
  p_committee text,
  p_limit int default 300
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_key text;
  v_id uuid;
  v_limit int := greatest(1, least(coalesce(p_limit, 300), 1000));
begin
  select value into v_key from public.private_config where key = 'registrations_key';
  if v_key is null or p_key is null or p_key <> v_key then
    perform pg_sleep(1);
    raise exception 'unauthorized';
  end if;

  select id into v_id from public.students
   where lower(name) = lower(btrim(coalesce(p_name, '')))
     and committee = btrim(coalesce(p_committee, ''));

  if v_id is null then
    return '[]'::jsonb;
  end if;

  return coalesce((
    select jsonb_agg(
             jsonb_build_object(
               'id', a.id,
               'kind', a.kind,
               'subject', a.subject,
               'label', a.label,
               'detail', a.detail,
               'session', a.session_id,
               'created_at', a.created_at
             ) order by a.created_at desc
           )
      from (
        select id, kind, subject, label, detail, session_id, created_at
          from public.student_activity
         where student_id = v_id
         order by created_at desc
         limit v_limit
      ) a
  ), '[]'::jsonb);
end;
$fn$;

revoke all on function public.admin_student_activity(text, text, text, int) from public;
grant execute on function public.admin_student_activity(text, text, text, int) to anon;

-- Clear one student's trail when the admin deletes the student from the dashboard.
create or replace function public.admin_clear_student_activity(p_key text, p_name text, p_committee text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_key text;
  v_id uuid;
  v_deleted int;
begin
  select value into v_key from public.private_config where key = 'registrations_key';
  if v_key is null or p_key is null or p_key <> v_key then
    perform pg_sleep(1);
    raise exception 'unauthorized';
  end if;

  select id into v_id from public.students
   where lower(name) = lower(btrim(coalesce(p_name, '')))
     and committee = btrim(coalesce(p_committee, ''));

  if v_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  delete from public.student_activity where student_id = v_id;
  get diagnostics v_deleted = row_count;
  return jsonb_build_object('ok', true, 'deleted', v_deleted);
end;
$fn$;

revoke all on function public.admin_clear_student_activity(text, text, text) from public;
grant execute on function public.admin_clear_student_activity(text, text, text) to anon;

-- ---------------------------------------------------------------------------
-- Deleting a student must really remove them everywhere: the students row,
-- their results, their activity trail, their synced profile blob, their
-- visitor-telemetry entries and their challenge-leaderboard row.
--
-- The dashboard only holds the private link key (not an admin session), so it
-- cannot delete the profile blob through /api/state; before this function the
-- profile stayed behind and the dashboard re-added the deleted student from it.
-- ---------------------------------------------------------------------------
create or replace function public.admin_delete_student_full(
  p_key text,
  p_name text,
  p_committee text,
  p_profile_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_key text;
  v_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_comm text := btrim(coalesce(p_committee, ''));
  v_profile text := nullif(btrim(coalesce(p_profile_key, '')), '');
  v_results int := 0;
  v_activity int := 0;
  v_students int := 0;
  v_profiles int := 0;
  v_visitors int := 0;
  v_challenges int := 0;
begin
  select value into v_key from public.private_config where key = 'registrations_key';
  if v_key is null or p_key is null or p_key <> v_key then
    perform pg_sleep(1);
    raise exception 'unauthorized';
  end if;

  if v_name = '' or v_comm = '' then
    return jsonb_build_object('ok', false, 'reason', 'missing_fields');
  end if;

  select id into v_id from public.students
   where lower(name) = lower(v_name) and committee = v_comm;

  delete from public.exam_results
   where v_id is not null and student_id = v_id;
  get diagnostics v_results = row_count;

  delete from public.student_activity
   where (v_id is not null and student_id = v_id)
      or (lower(student_name) = lower(v_name) and committee = v_comm);
  get diagnostics v_activity = row_count;

  delete from public.students
   where v_id is not null and id = v_id;
  get diagnostics v_students = row_count;

  if v_profile is not null then
    delete from public.app_state where key = 'student_profile::' || v_profile;
    get diagnostics v_profiles = row_count;
  end if;

  update public.app_state
     set value = coalesce((
           select jsonb_agg(elem)
             from jsonb_array_elements(
                    case when jsonb_typeof(value) = 'array' then value else '[]'::jsonb end
                  ) elem
            where not (
              lower(coalesce(elem->>'studentName', '')) = lower(v_name)
              and btrim(coalesce(elem->>'studentCommittee', '')) = v_comm
            )
         ), '[]'::jsonb),
         updated_at = now()
   where key = 'visitor_telemetry_log_v1'
     and jsonb_typeof(value) = 'array';
  get diagnostics v_visitors = row_count;

  update public.app_state
     set value = coalesce((
           select jsonb_agg(elem)
             from jsonb_array_elements(
                    case when jsonb_typeof(value) = 'array' then value else '[]'::jsonb end
                  ) elem
            where not (v_profile is not null and elem->>'profileKey' = v_profile)
         ), '[]'::jsonb),
         updated_at = now()
   where key = 'challenge_leaderboard_v1'
     and jsonb_typeof(value) = 'array';
  get diagnostics v_challenges = row_count;

  return jsonb_build_object(
    'ok', true,
    'found', v_id is not null,
    'students', v_students,
    'results', v_results,
    'activity', v_activity,
    'profiles', v_profiles,
    'visitors', v_visitors,
    'challenges', v_challenges
  );
end;
$fn$;

revoke all on function public.admin_delete_student_full(text, text, text, text) from public;
grant execute on function public.admin_delete_student_full(text, text, text, text) to anon;
