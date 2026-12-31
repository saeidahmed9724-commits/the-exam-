-- The Exam: one row per student, results linked to students, and the private
-- registrations dashboard behind an unguessable key. Apply in Supabase SQL editor.

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  committee text not null,
  visits integer not null default 1,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create unique index if not exists students_name_committee_idx
  on public.students (lower(name), committee);

alter table public.students enable row level security;
revoke all on public.students from anon, authenticated;

alter table public.exam_results
  add column if not exists student_id uuid references public.students(id) on delete set null;
create index if not exists exam_results_student_idx on public.exam_results (student_id);

create table if not exists public.private_config (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
alter table public.private_config enable row level security;
revoke all on public.private_config from anon, authenticated;

-- Called by the site on every entry: one row per student, visits counter bumps.
create or replace function public.register_signin(p_name text, p_committee text)
returns uuid
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_name text := left(btrim(coalesce(p_name, '')), 120);
  v_comm text := left(btrim(coalesce(p_committee, '')), 40);
  v_id uuid;
begin
  if v_name = '' or v_comm = '' then
    raise exception 'missing_fields';
  end if;
  if v_name ~ '[0-9]' then
    raise exception 'name_has_digits';
  end if;
  if v_comm !~ '^[0-9]+$' then
    raise exception 'committee_not_numeric';
  end if;
  -- Committees run 1..26: nothing else may be written as a student identity.
  if length(v_comm) > 3 or v_comm::int < 1 or v_comm::int > 26 then
    raise exception 'committee_out_of_range';
  end if;
  insert into public.students (name, committee)
  values (v_name, v_comm)
  on conflict (lower(name), committee) do update
    set visits = public.students.visits + 1,
        last_seen = now(),
        name = excluded.name
  returning id into v_id;
  return v_id;
end;
$fn$;
revoke all on function public.register_signin(text, text) from public;
grant execute on function public.register_signin(text, text) to anon;

-- Private dashboard: only answers with the key in the private link.
drop function if exists public.admin_registrations(text);
create or replace function public.admin_registrations(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_key text;
begin
  select value into v_key from public.private_config where key = 'registrations_key';
  if v_key is null or p_key is null or p_key <> v_key then
    perform pg_sleep(1);
    raise exception 'unauthorized';
  end if;
  return (
    select jsonb_build_object(
      'total_students', (select count(*) from public.students),
      'total_signins', (select coalesce(sum(visits), 0) from public.students),
      'unlinked_results', (select count(*) from public.exam_results where student_id is null),
      'students', coalesce((
        select jsonb_agg(row_json order by last_seen desc)
        from (
          select s.last_seen,
                 jsonb_build_object(
                   'name', s.name,
                   'committee', s.committee,
                   'visits', s.visits,
                   'first_seen', s.first_seen,
                   'last_seen', s.last_seen,
                   'exams', coalesce(r.exams, 0),
                   'avg_pct', r.avg_pct,
                   'best_pct', r.best_pct,
                   'last_pct', r.last_pct,
                   'passed', coalesce(r.passed, 0),
                   'last_exam_at', r.last_exam_at
                 ) as row_json
          from public.students s
          left join lateral (
            select count(*) as exams,
                   round(avg(case when e.max_score > 0 then e.total_score::numeric * 100 / e.max_score else 0 end), 1) as avg_pct,
                   max(case when e.max_score > 0 then round(e.total_score::numeric * 100 / e.max_score, 1) else 0 end) as best_pct,
                   count(*) filter (where e.is_passed) as passed,
                   max(e.created_at) as last_exam_at,
                   (array_agg(case when e.max_score > 0 then round(e.total_score::numeric * 100 / e.max_score, 1) else 0 end
                              order by e.created_at desc))[1] as last_pct
            from public.exam_results e
            where e.student_id = s.id
          ) r on true
        ) q
      ), '[]'::jsonb)
    )
  );
end;
$fn$;
revoke all on function public.admin_registrations(text) from public;
grant execute on function public.admin_registrations(text) to anon;

create or replace function public.admin_delete_student(p_key text, p_name text, p_committee text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_key text;
  v_id uuid;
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
  delete from public.exam_results where student_id = v_id;
  delete from public.students where id = v_id;
  return jsonb_build_object('ok', true);
end;
$fn$;
revoke all on function public.admin_delete_student(text, text, text) from public;
grant execute on function public.admin_delete_student(text, text, text) to anon;
