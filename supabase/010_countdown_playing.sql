-- 010: the countdown to PLAYING is driven by server time.
--
-- Bug: room_apply 'start' wrote status COUNTDOWN with startedAtMs = now + 5s,
-- and nothing ever wrote PLAYING. The client helper
-- promoteRoomIfCountdownElapsed() existed but was never called, so a room that
-- started stayed on the countdown for ever: no questions, no clock.
--
-- Fix: reading a room derives PLAYING once the start time has passed, using the
-- server clock (public.room_ms()). Any client that asks is enough; no event has
-- to arrive. The old body is kept as room_view_base so this is reversible:
--   drop function public.room_view(jsonb);
--   alter function public.room_view_base(jsonb) rename to room_view;
--
-- The app also derives it locally (services/challengeService.ts) so a stalled
-- poll cannot freeze the screen.

alter function public.room_view(jsonb) rename to room_view_base;

create or replace function public.room_view(p_room jsonb)
returns jsonb
language sql
immutable
as $$
  select case
           when public.room_view_base(p_room)->>'status' = 'COUNTDOWN'
            and public.room_ms() >= coalesce((p_room->>'startedAtMs')::bigint, 9223372036854775807)
           then jsonb_set(public.room_view_base(p_room), '{status}', '"PLAYING"')
           else public.room_view_base(p_room)
         end;
$$;

grant execute on function public.room_view(jsonb) to anon, authenticated;
