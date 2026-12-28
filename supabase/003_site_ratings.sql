-- ============================================================================
-- EXAM COMMUNITY — student ratings (تقييم الطلبة للموقع)
-- Run once in Supabase Dashboard -> SQL Editor. Idempotent / safe re-run.
--
-- One rating row per student: 1-5 stars + an optional written opinion.
-- Students write through submit_site_rating() with the public key and never
-- read the table; the private registrations dashboard reads everything with
-- admin_ratings() behind the same unguessable key as admin_registrations().
-- ============================================================================

create table if not exists public.site_ratings (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.students(id) on delete cascade,
  student_name text not null default '',
  committee text not null default '',
  stars integer not null check (stars between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists site_ratings_created_idx
  on public.site_ratings (created_at desc);

alter table public.site_ratings enable row level security;
revoke all on public.site_ratings from anon, authenticated;

-- Student sends (or corrects) their one rating. One row per student, ever.
create or replace function public.submit_site_rating(
  p_student_id uuid,
  p_stars integer,
  p_comment text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_name text;
  v_comm text;
  v_stars integer := coalesce(p_stars, 0);
  v_comment text;
begin
  if p_student_id is null then
    raise exception 'missing_student';
  end if;
  if v_stars < 1 or v_stars > 5 then
    raise exception 'invalid_stars';
  end if;

  v_comment := left(btrim(coalesce(p_comment, '')), 600);

  select s.name, s.committee into v_name, v_comm
    from public.students s
   where s.id = p_student_id;

  if v_name is null then
    raise exception 'unknown_student';
  end if;

  insert into public.site_ratings (student_id, student_name, committee, stars, comment)
  values (p_student_id, v_name, v_comm, v_stars, v_comment)
  on conflict (student_id) do update
    set stars = excluded.stars,
        comment = excluded.comment,
        student_name = excluded.student_name,
        committee = excluded.committee,
        updated_at = now();

  return jsonb_build_object('ok', true, 'stars', v_stars);
end;
$fn$;

revoke all on function public.submit_site_rating(uuid, integer, text) from public;
grant execute on function public.submit_site_rating(uuid, integer, text) to anon;

-- Has this student rated yet, and when? Drives the "ask again after 30 days" rule.
create or replace function public.my_site_rating(p_student_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_row public.site_ratings;
begin
  if p_student_id is null then
    return jsonb_build_object('rated', false);
  end if;

  select * into v_row from public.site_ratings where student_id = p_student_id;
  if v_row.id is null then
    return jsonb_build_object('rated', false);
  end if;

  return jsonb_build_object(
    'rated', true,
    'stars', v_row.stars,
    'comment', v_row.comment,
    'updated_at', v_row.updated_at
  );
end;
$fn$;

revoke all on function public.my_site_rating(uuid) from public;
grant execute on function public.my_site_rating(uuid) to anon;

-- Private dashboard: every rating + the average, behind the private link key.
create or replace function public.admin_ratings(p_key text)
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

  return jsonb_build_object(
    'total', (select count(*) from public.site_ratings),
    'avg', (select round(avg(stars)::numeric, 2) from public.site_ratings),
    'distribution', coalesce((
      select jsonb_agg(jsonb_build_object('stars', g, 'count', coalesce(c.n, 0)) order by g desc)
        from generate_series(1, 5) g
        left join (
          select stars, count(*) as n from public.site_ratings group by stars
        ) c on c.stars = g
    ), '[]'::jsonb),
    'ratings', coalesce((
      select jsonb_agg(row_json order by created_at desc)
        from (
          select r.created_at,
                 jsonb_build_object(
                   'name', r.student_name,
                   'committee', r.committee,
                   'stars', r.stars,
                   'comment', r.comment,
                   'created_at', r.created_at,
                   'updated_at', r.updated_at
                 ) as row_json
            from public.site_ratings r
           order by r.created_at desc
           limit 500
        ) q
    ), '[]'::jsonb)
  );
end;
$fn$;

revoke all on function public.admin_ratings(text) from public;
grant execute on function public.admin_ratings(text) to anon;
