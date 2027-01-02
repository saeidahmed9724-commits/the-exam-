-- 011: editing your name or committee keeps the same student row.
--
-- register_signin keyed students on (lower(name), committee), so an edit wrote a
-- second row and the private registrations list showed the same person twice.
-- The app now carries a stable profile key (minted once at registration, kept on
-- every edit); this makes the row follow that key.
--
-- Safe to re-run. Reversible: drop the column and restore the two-argument
-- register_signin from 004_committee_range.sql.

alter table public.students add column if not exists profile_key text;

create unique index if not exists students_profile_key_uidx
  on public.students (profile_key) where profile_key is not null;

create or replace function public.register_signin(
  p_name text,
  p_committee text,
  p_profile_key text default null,
  p_student_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_name text := left(btrim(coalesce(p_name, '')), 120);
  v_comm text := left(btrim(coalesce(p_committee, '')), 40);
  v_key  text := nullif(left(btrim(coalesce(p_profile_key, '')), 96), '');
  v_id   uuid;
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
  if length(v_comm) > 3 or v_comm::int < 1 or v_comm::int > 26 then
    raise exception 'committee_out_of_range';
  end if;

  -- The same person coming back after an edit: the device already holds the
  -- student id, which is the most durable link a row can have. A row that
  -- predates profile keys is claimed here instead of being duplicated.
  if p_student_id is not null then
    select id into v_id from public.students where id = p_student_id;
    if v_id is not null then
      update public.students
         set name = v_name,
             committee = v_comm,
             profile_key = coalesce(public.students.profile_key, v_key),
             visits = public.students.visits + 1,
             last_seen = now()
       where id = v_id;
      return v_id;
    end if;
  end if;

  -- Otherwise the stable key minted at registration.
  if v_key is not null then
    select id into v_id from public.students where profile_key = v_key;
    if v_id is not null then
      update public.students
         set name = v_name,
             committee = v_comm,
             visits = public.students.visits + 1,
             last_seen = now()
       where id = v_id;
      return v_id;
    end if;
  end if;

  insert into public.students (name, committee, profile_key)
  values (v_name, v_comm, v_key)
  on conflict (lower(name), committee) do update
    set visits = public.students.visits + 1,
        last_seen = now(),
        name = excluded.name,
        -- a row that predates the key is claimed by the first key that names it
        profile_key = coalesce(public.students.profile_key, excluded.profile_key)
  returning id into v_id;
  return v_id;
end;
$fn$;

-- Only the three-argument form stays, so a two-argument call still resolves
-- (the third defaults) instead of becoming ambiguous.
drop function if exists public.register_signin(text, text);
drop function if exists public.register_signin(text, text, text);

revoke all on function public.register_signin(text, text, text, uuid) from public;
grant execute on function public.register_signin(text, text, text, uuid) to anon;
