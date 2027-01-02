-- 015: a closed room's pending invites stop existing for the people holding them.
--
-- Two places hold an invite: the room row (challenge_room::<code>) and the
-- target's inbox (challenge_inbox::<player>). When a room closes, every close
-- path now expires both, so no one sees a dead invitation and no accept can
-- fail on a room that is gone.
--
-- Applied to the live project on 2027-01-02.

-- Mark every pending invite for one room expired, in the room and in every inbox.
create or replace function public.room_invites_expire(p_code text)
returns int
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_n int := 0;
begin
  update app_state
     set value = jsonb_set(value, '{invites}', coalesce((
           select jsonb_agg(case when (i->>'code') = p_code
                                  and coalesce(i->>'status','sent') in ('sent','pending')
                                then jsonb_set(i, '{status}', '"expired"') else i end)
           from jsonb_array_elements(coalesce(value->'invites','[]'::jsonb)) i), '[]'::jsonb)),
         updated_at = now()
   where key like 'challenge_inbox::%'
     and exists (select 1 from jsonb_array_elements(coalesce(value->'invites','[]'::jsonb)) i
                  where (i->>'code') = p_code and coalesce(i->>'status','sent') in ('sent','pending'));
  get diagnostics v_n = row_count;

  update app_state
     set value = jsonb_set(value, '{invites}', coalesce((
           select jsonb_agg(case when coalesce(i->>'status','sent') in ('sent','pending')
                                then jsonb_set(i, '{status}', '"expired"') else i end)
           from jsonb_array_elements(coalesce(value->'invites','[]'::jsonb)) i), '[]'::jsonb)),
         updated_at = now()
   where key = 'challenge_room::' || p_code;

  return v_n;
end;
$fn$;
revoke all on function public.room_invites_expire(text) from public;

-- Every writer of a room row goes through app_state, so the trigger catches
-- the manual close, the auto-close and the cleaner without touching the engine.
create or replace function public.room_close_expire_invites()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.key like 'challenge_room::%'
     and coalesce(new.value->>'status','') = 'CLOSED'
     and coalesce(old.value->>'status','') <> 'CLOSED' then
    perform public.room_invites_expire(substring(new.key from length('challenge_room::') + 1));
  end if;
  return null;
end;
$fn$;

drop trigger if exists room_close_expire_invites on public.app_state;
create trigger room_close_expire_invites
after update on public.app_state
for each row execute function public.room_close_expire_invites();

-- Sweep for rooms that closed before the trigger existed, or whose row is gone.
create or replace function public.room_invites_gc()
returns int
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_n int;
begin
  update app_state s
     set value = jsonb_set(s.value, '{invites}', coalesce((
           select jsonb_agg(case when exists (
                    select 1 from app_state r
                     where r.key = 'challenge_room::' || (i->>'code')
                       and coalesce(r.value->>'status','') <> 'CLOSED')
                  then i else jsonb_set(i, '{status}', '"expired"') end)
           from jsonb_array_elements(coalesce(s.value->'invites','[]'::jsonb)) i), '[]'::jsonb)),
         updated_at = now()
   where s.key like 'challenge_inbox::%'
     and exists (select 1 from jsonb_array_elements(coalesce(s.value->'invites','[]'::jsonb)) i
                  where coalesce(i->>'status','sent') in ('sent','pending'));
  get diagnostics v_n = row_count;
  return v_n;
end;
$fn$;
revoke all on function public.room_invites_gc() from public;

-- One nightly entry point for both cleanups (pg_cron runs a single statement).
create or replace function public.nightly_gc()
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
begin
  return jsonb_build_object(
    'device_rows_deleted', public.device_sessions_gc(),
    'inboxes_cleaned', public.room_invites_gc());
end;
$fn$;
revoke all on function public.nightly_gc() from public;

-- Schedule (run once, in the dashboard):
--   create extension if not exists pg_cron;
--   select cron.schedule('device_sessions_gc_daily', '17 3 * * *',
--     $job$select public.nightly_gc();$job$);
