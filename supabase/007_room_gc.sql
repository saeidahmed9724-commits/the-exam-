-- ============================================================================
-- Dead rooms clean themselves up.
--
-- A room used to keep its LOBBY status until its 2-hour expiry even when every
-- player had closed the app, so it still showed as "غرفة شغالة" to whoever came
-- back, and friends kept seeing someone "in a lobby" that nobody was in.
--
-- room_gc() closes any room that has no live seat (nobody seen in the last 75
-- seconds, which is past the 60-second reconnect grace), no players at all, or
-- whose expiry has passed. It also drops the player pointers and cancels the
-- pending invites of a room it closes, so nobody is left pointing at a dead
-- room. Safe to call as often as you like.
-- ============================================================================

create or replace function public.room_gc()
returns int
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_now    bigint := public.room_ms();
  v_closed int := 0;
  v_live   int;
  r        record;
begin
  for r in select key, value from public.app_state where key like 'challenge_room::%' loop
    if coalesce(r.value->>'status', '') in ('CLOSED', 'FINISHED') then
      continue;
    end if;

    select count(*) into v_live
      from jsonb_array_elements(coalesce(r.value->'players', '[]'::jsonb)) p
     where coalesce((p->>'lastSeenMs')::bigint, 0) > v_now - 75000;

    if v_live = 0
       or jsonb_array_length(coalesce(r.value->'players', '[]'::jsonb)) = 0
       or v_now > coalesce((r.value->>'expiresAtMs')::bigint, 0) then

      update public.app_state
         set value = jsonb_set(
               jsonb_set(
                 jsonb_set(r.value, '{status}', '"CLOSED"'),
                 '{hostId}', '""'),
               '{closedAtMs}', to_jsonb(v_now)),
             updated_at = now()
       where key = r.key;

      -- Nobody keeps a seat in a room that is gone.
      update public.app_state
         set value = jsonb_set(value, '{code}', 'null'::jsonb), updated_at = now()
       where key like 'challenge_player::%'
         and (value->>'code') = (r.value->>'code');

      -- Pending invites into it are dead too.
      update public.app_state
         set value = jsonb_set(value, '{invites}', coalesce((
               select jsonb_agg(case when i->>'code' = (r.value->>'code')
                                     then jsonb_set(i, '{status}', '"expired"') else i end)
                 from jsonb_array_elements(coalesce(value->'invites', '[]'::jsonb)) i), '[]'::jsonb)),
             updated_at = now()
       where key like 'challenge_inbox::%'
         and exists (
           select 1 from jsonb_array_elements(coalesce(value->'invites', '[]'::jsonb)) i
            where i->>'code' = (r.value->>'code') and (i->>'status') = 'sent');

      update public.friend_invites
         set status = 'expired', responded_ms = v_now
       where room_code = (r.value->>'code') and status = 'pending';

      update public.friend_join_requests
         set status = 'expired', responded_ms = v_now
       where room_code = (r.value->>'code') and status = 'pending';

      v_closed := v_closed + 1;
    end if;
  end loop;

  return v_closed;
end $$;

grant execute on function public.room_gc() to anon, authenticated;
