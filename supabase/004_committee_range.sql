-- Committee numbers run 1..26 (Saeid, Dec 31 2026).
-- register_signin is the only path that writes a student row, so the range is
-- enforced there as well as in the site form: a name-less, digit-less or
-- out-of-range identity never reaches public.students.
-- Safe to re-run.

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
