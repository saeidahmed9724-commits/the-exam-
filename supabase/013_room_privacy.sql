-- 013: the room privacy setting is enforced where people actually join.
--
-- Before this, «مين يدخل الغرفة» was stored on the room and never read: any
-- 6-digit code walked straight in. The join-request functions existed but no
-- screen ever called them.
--
-- Now public.room_apply is a thin gate in front of the engine (kept as
-- room_apply_core, revoked from anon so the gate cannot be skipped):
--   open      anyone with the code (the default, so link sharing keeps working)
--   friends   only the host's friends
--   approval  a request the host answers; the joiner waits on this screen
--   invite    only someone the host invited
-- A player already seated is never gated (that is the reconnect path).

alter function public.room_apply(text, jsonb) rename to room_apply_core;
revoke all on function public.room_apply_core(text, jsonb) from anon, authenticated;

create or replace function public.room_apply(p_action text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_code text := regexp_replace(coalesce(p_payload->>'code',''), '[^0-9]', '', 'g');
  v_player text := coalesce(p_payload->>'playerId','');
  v_room jsonb;
  v_privacy text;
  v_has boolean;
  v_req public.friend_join_requests;
begin
  if p_action <> 'join' or v_code = '' or v_player = '' then
    return public.room_apply_core(p_action, p_payload);
  end if;
  select value into v_room from app_state where key = 'challenge_room::'||v_code;
  if v_room is null then
    return public.room_apply_core(p_action, p_payload);
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(v_room->'players','[]'::jsonb)) p
              where p->>'id' = v_player) then
    return public.room_apply_core(p_action, p_payload);
  end if;

  v_privacy := coalesce(v_room->'settings'->>'privacy', 'open');

  if v_privacy = 'invite' then
    select exists (
      select 1 from jsonb_array_elements(coalesce(v_room->'invites','[]'::jsonb)) i
       where i->>'targetId' = v_player
         and (i->>'status') in ('sent','accepted')
         and coalesce((i->>'expiresAtMs')::bigint,0) > public.room_ms()
    ) into v_has;
    if not v_has then
      return jsonb_build_object('ok', false, 'error', 'invite_only');
    end if;

  elsif v_privacy = 'friends' then
    if not public.friend_are_friends(v_player, coalesce(v_room->>'hostId','')) then
      return jsonb_build_object('ok', false, 'error', 'not_friend');
    end if;

  elsif v_privacy = 'approval' then
    -- the newest answer decides: approved lets them in, refused stays refused
    select * into v_req from public.friend_join_requests
     where room_code = v_code and from_key = v_player
     order by created_ms desc limit 1;
    if not found then
      insert into public.friend_join_requests(room_code, from_key, host_key, status, created_ms)
      values (v_code, v_player, coalesce(v_room->>'hostId',''), 'pending', public.room_ms())
      returning * into v_req;
      perform public.friend_notify(coalesce(v_room->>'hostId',''), 'join_request',
        jsonb_build_object('roomCode', v_code, 'requestId', v_req.id::text));
    end if;
    if v_req.status = 'refused' then
      return jsonb_build_object('ok', false, 'error', 'refused', 'requestId', v_req.id::text);
    end if;
    if v_req.status <> 'approved' then
      return jsonb_build_object('ok', false, 'error', 'pending_approval', 'requestId', v_req.id::text);
    end if;
  end if;

  return public.room_apply_core(p_action, p_payload);
end;
$fn$;

grant execute on function public.room_apply(text, jsonb) to anon, authenticated;

-- Who is knocking on this host's approval-only rooms.
create or replace function public.room_join_requests(p_host text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('requests', coalesce(jsonb_agg(jsonb_build_object(
      'id', j.id::text,
      'roomCode', j.room_code,
      'fromKey', j.from_key,
      'fromName', coalesce(u.name, ''),
      'fromFriendId', coalesce(u.friend_id, ''),
      'createdMs', j.created_ms
    ) order by j.created_ms), '[]'::jsonb))
  from public.friend_join_requests j
  left join public.friend_users u on u.profile_key = j.from_key
  where j.host_key = p_host and j.status = 'pending';
$$;
grant execute on function public.room_join_requests(text) to anon, authenticated;

-- Where the asker stands.
create or replace function public.room_join_status(p_code text, p_player text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('status', coalesce((
    select j.status from public.friend_join_requests j
     where j.room_code = p_code and j.from_key = p_player
     order by j.created_ms desc limit 1), 'none'));
$$;
grant execute on function public.room_join_status(text, text) to anon, authenticated;
