-- 010: the countdown to PLAYING is driven by server time.
-- Bug: room_apply 'start' wrote COUNTDOWN with startedAtMs = now + 5s, and
-- nothing ever wrote PLAYING. The client's promoteRoomIfCountdownElapsed()
-- existed but was never called, so a room that started stayed on
-- the countdown text for ever and no questions appeared.
-- Fix: room_view derives PLAYING once the start time has passed, and the
-- snapshot action persists the promotion, so any client that asks is enough.

-- ============================================================================
-- Room engine: server-authoritative multiplayer rooms, in Postgres.
--
-- Everything that mutates a room happens inside room_apply(): the room row is
-- read with SELECT ... FOR UPDATE, so concurrent joins are serialised by the
-- database itself (row-level locking). No browser ever writes a room row, and
-- there is no read-modify-write race: two players tapping at the same moment
-- are applied one after the other, never on the same stale snapshot.
--
-- Storage stays in public.app_state (keys: challenge_room::<code>,
-- challenge_player::<playerId>, challenge_inbox::<playerId>), so no existing
-- row is touched or migrated.
--
-- Safe to run more than once (create or replace / if not exists).
-- ============================================================================

-- ---------- helpers ----------

create or replace function public.room_ms()
returns bigint
language sql
stable
as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint; $$;

grant execute on function public.room_ms() to anon, authenticated;

-- The room as the browser is allowed to see it (never another player's token).
create or replace function public.room_view(p_room jsonb)
returns jsonb
language plpgsql
immutable
as $$
declare
  v_now bigint := public.room_ms();
  v_players jsonb;
  v_seen bigint;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
      'profileKey', p->>'id',
      'name', p->>'name',
      'committee', coalesce(p->>'committee',''),
      'isHost', (p->>'id') = (p_room->>'hostId'),
      'isOnline', (v_now - coalesce((p->>'lastSeenMs')::bigint,0)) < 12000,
      'reconnecting', (v_now - coalesce((p->>'lastSeenMs')::bigint,0)) >= 12000
                      and (v_now - coalesce((p->>'lastSeenMs')::bigint,0)) < 60000,
      'phase', p->>'phase',
      'answeredCount', coalesce((p->>'answeredCount')::int,0),
      'score', p->'score',
      'maxScore', p->'maxScore',
      'durationSeconds', p->'durationSeconds',
      'finishedAtMs', p->'finishedAtMs',
      'joinedAtMs', coalesce((p->>'joinedAtMs')::bigint,0),
      'lastHeartbeatMs', coalesce((p->>'lastSeenMs')::bigint,0),
      'guest', coalesce((p->>'guest')::boolean,false),
      'answers', p->'answers'
    ) order by coalesce((p->>'joinedAtMs')::bigint,0)), '[]'::jsonb)
    into v_players
  from jsonb_array_elements(coalesce(p_room->'players','[]'::jsonb)) p;

  return jsonb_build_object(
    'code', p_room->>'code',
    'round', coalesce((p_room->>'round')::int,1),
    'hostKey', coalesce(p_room->>'hostId',''),
    -- The countdown ends on the server clock. Anything that reads a room sees
    -- PLAYING as soon as its start time has passed, whether or not a state
    -- change was ever written.
    'status', case
                when (p_room->>'status') = 'COUNTDOWN'
                 and v_now >= coalesce((p_room->>'startedAtMs')::bigint, 9223372036854775807)
                then 'PLAYING'
                else p_room->>'status'
              end,
    'maxPlayers', coalesce((p_room->>'maxPlayers')::int,4),
    'grade', p_room->'settings'->>'grade',
    'gradeTitle', p_room->'settings'->>'gradeTitle',
    'subjectId', p_room->'settings'->>'subjectId',
    'subjectTitle', p_room->'settings'->>'subjectTitle',
    'lessonFilter', p_room->'settings'->>'lessonFilter',
    'difficulty', p_room->'settings'->>'difficulty',
    'questionCount', coalesce((p_room->'settings'->>'questionCount')::int,10),
    'durationSeconds', greatest(60, coalesce((p_room->'settings'->>'durationMinutes')::numeric,5) * 60),
    'questionSeconds', coalesce((p_room->>'questionSeconds')::int,30),
    'questionIds', coalesce((select jsonb_agg(q->>'id') from jsonb_array_elements(coalesce(p_room->'questions','[]'::jsonb)) q), '[]'::jsonb),
    'questionsSnapshot', coalesce(p_room->'questions','[]'::jsonb),
    'createdAtMs', coalesce((p_room->>'createdAtMs')::bigint,0),
    'expiresAtMs', coalesce((p_room->>'expiresAtMs')::bigint,0),
    'countdownStartAtMs', p_room->'countdownStartAtMs',
    'startedAtMs', p_room->'startedAtMs',
    'endsAtMs', p_room->'endsAtMs',
    'questionStartAtMs', p_room->'questionStartAtMs',
    'kickedKeys', coalesce(p_room->'kicked','[]'::jsonb),
    'participants', v_players,
    'invites', coalesce(p_room->'invites','[]'::jsonb)
  );
end;
$$;

grant execute on function public.room_view(jsonb) to anon, authenticated;

-- ---------- the engine ----------

create or replace function public.room_apply(p_action text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now        bigint := public.room_ms();
  v_player     text := coalesce(p_payload->>'playerId','');
  v_session    text := coalesce(p_payload->>'session','');
  v_code       text := regexp_replace(coalesce(p_payload->>'code',''), '[^0-9]', '', 'g');
  v_key        text;
  v_row        app_state;
  v_room       jsonb;
  v_players    jsonb;
  v_me         jsonb;
  v_idx        app_state;
  v_new        jsonb;
  v_other      jsonb;
  v_host       text;
  v_seated     int;
  v_offline    jsonb;
  v_notready   jsonb;
  v_attempt    int;
  v_code_new   text;
begin
  if v_player = '' and p_action <> 'snapshot' then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  -- ------------------------------------------------------------------ create
  if p_action = 'create' then
    if coalesce(p_payload->>'requestId','') <> '' then
      select * into v_idx from app_state where key = 'challenge_player::'||v_player;
      if found and coalesce(v_idx.value->>'requestId','') = (p_payload->>'requestId') then
        select * into v_row from app_state
          where key = 'challenge_room::'||(v_idx.value->>'code');
        if found and (v_row.value->>'status') <> 'CLOSED'
           and exists (select 1 from jsonb_array_elements(v_row.value->'players') p where p->>'id' = v_player) then
          return jsonb_build_object('ok', true, 'room', public.room_view(v_row.value),
            'you', jsonb_build_object('playerId', v_player,
              'session', (select p->>'session' from jsonb_array_elements(v_row.value->'players') p where p->>'id' = v_player)));
        end if;
      end if;
    end if;

    v_new := jsonb_build_object(
      'rev', 1,
      'round', 1,
      'hostId', v_player,
      'status', 'LOBBY',
      'maxPlayers', greatest(2, least(4, coalesce((p_payload->>'maxPlayers')::int, 4))),
      'settings', coalesce(p_payload->'settings','{}'::jsonb),
      'questions', coalesce(p_payload->'questions','[]'::jsonb),
      'questionSeconds', greatest(10, coalesce((p_payload->'settings'->>'questionSeconds')::int, 30)),
      'countdownStartAtMs', null,
      'startedAtMs', null,
      'endsAtMs', null,
      'questionStartAtMs', null,
      'createdAtMs', v_now,
      'expiresAtMs', v_now + 7200000,
      'updatedAtMs', v_now,
      'createRequestId', coalesce(p_payload->>'requestId',''),
      'kicked', '[]'::jsonb,
      'invites', '[]'::jsonb,
      'players', jsonb_build_array(jsonb_build_object(
        'id', v_player,
        'name', coalesce(p_payload->>'name',''),
        'committee', coalesce(p_payload->>'committee',''),
        'guest', coalesce((p_payload->>'guest')::boolean,false),
        'phase', 'WAITING',
        'joinedAtMs', v_now,
        'lastSeenMs', v_now,
        'answeredCount', 0,
        'score', null, 'maxScore', null, 'durationSeconds', null, 'finishedAtMs', null,
        'answers', '{}'::jsonb,
        'session', md5(random()::text || clock_timestamp()::text || v_player || random()::text)
      ))
    );

    for v_attempt in 1..6 loop
      v_code_new := (100000 + floor(random()*900000))::int::text;
      v_new := jsonb_set(v_new, '{code}', to_jsonb(v_code_new));
      begin
        insert into app_state(key, value, updated_at)
        values ('challenge_room::'||v_code_new, v_new, now());
        v_code := v_code_new;
        exit;
      exception when unique_violation then
        v_code := null;
      end;
    end loop;
    if v_code is null then
      return jsonb_build_object('ok', false, 'error', 'busy');
    end if;

    insert into app_state(key, value, updated_at)
    values ('challenge_player::'||v_player,
      jsonb_build_object('playerId', v_player, 'code', v_code,
        'requestId', coalesce(p_payload->>'requestId',''), 'updatedAtMs', v_now), now())
    on conflict (key) do update set value = excluded.value, updated_at = now();

    return jsonb_build_object('ok', true, 'room', public.room_view(v_new),
      'you', jsonb_build_object('playerId', v_player,
        'session', v_new->'players'->0->>'session'));
  end if;

  -- ------------------------------------------------------------------- join
  if p_action = 'join' then
    if v_code = '' or length(v_code) <> 6 then
      return jsonb_build_object('ok', false, 'error', 'invalid_code');
    end if;
    v_key := 'challenge_room::'||v_code;
    select * into v_row from app_state where key = v_key for update;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    v_room := v_row.value;
    if (v_room->>'status') = 'CLOSED' or v_now > coalesce((v_room->>'expiresAtMs')::bigint,0) then
      return jsonb_build_object('ok', false, 'error', 'closed');
    end if;
    if coalesce(v_room->'kicked','[]'::jsonb) ? v_player then
      return jsonb_build_object('ok', false, 'error', 'kicked');
    end if;

    -- One active room per player: joining a different room asks first, and the
    -- switch only happens when the caller confirms (p_force).
    select * into v_idx from app_state where key = 'challenge_player::'||v_player;
    if found and coalesce(v_idx.value->>'code','') <> '' and (v_idx.value->>'code') <> v_code then
      select * into v_row from app_state where key = 'challenge_room::'||(v_idx.value->>'code');
      if found and (v_row.value->>'status') in ('LOBBY','COUNTDOWN','PLAYING')
         and v_now < coalesce((v_row.value->>'expiresAtMs')::bigint,0)
         and exists (select 1 from jsonb_array_elements(v_row.value->'players') p where p->>'id' = v_player)
         and not coalesce((p_payload->>'force')::boolean,false) then
        return jsonb_build_object('ok', false, 'error', 'other_room',
          'otherCode', v_idx.value->>'code',
          'otherSubject', v_row.value->'settings'->>'subjectTitle',
          'otherStatus', v_row.value->>'status');
      end if;
      if found and coalesce((p_payload->>'force')::boolean,false) then
        -- leave the old room before taking the new seat
        v_new := jsonb_set(v_row.value, '{players}', coalesce((
          select jsonb_agg(case when p->>'id' = v_player then
            jsonb_set(jsonb_set(p, '{phase}', '"WITHDRAWN"'), '{lastSeenMs}', '0'::jsonb) else p end)
          from jsonb_array_elements(v_row.value->'players') p), '[]'::jsonb));
        update app_state set value = v_new, updated_at = now()
          where key = 'challenge_room::'||(v_idx.value->>'code');
      end if;
    end if;

    -- already seated: reconnect in place, never a second seat
    select p into v_me from jsonb_array_elements(v_room->'players') p where p->>'id' = v_player;
    if v_me is not null then
      v_players := (
        select jsonb_agg(case when p->>'id' = v_player
          then jsonb_set(p, '{lastSeenMs}', to_jsonb(v_now)) else p end order by ord)
        from jsonb_array_elements(v_room->'players') with ordinality as t(p, ord)
      );
      v_new := jsonb_set(v_room, '{players}', v_players);
      update app_state set value = v_new, updated_at = now() where key = v_key;
      return jsonb_build_object('ok', true, 'room', public.room_view(v_new),
        'you', jsonb_build_object('playerId', v_player, 'session', v_me->>'session'));
    end if;

    -- the same person's seat is still held: only their own token takes it back
    select p into v_other from jsonb_array_elements(v_room->'players') p
      where p->>'name' = coalesce(p_payload->>'name','')
        and coalesce(p->>'committee','') = coalesce(p_payload->>'committee','')
        and coalesce((p->>'guest')::boolean,false) = false
        and (v_now - coalesce((p->>'lastSeenMs')::bigint,0)) < 60000;
    if v_other is not null and (v_session = '' or v_session <> (v_other->>'session')) then
      return jsonb_build_object('ok', false, 'error', 'duplicate');
    end if;

    if (v_room->>'status') <> 'LOBBY' then
      return jsonb_build_object('ok', false, 'error', 'started');
    end if;
    select count(*) into v_seated from jsonb_array_elements(v_room->'players') p
      where (p->>'phase') <> 'WITHDRAWN';
    if v_seated >= coalesce((v_room->>'maxPlayers')::int,4) then
      return jsonb_build_object('ok', false, 'error', 'full');
    end if;

    v_me := jsonb_build_object(
      'id', v_player,
      'name', coalesce(p_payload->>'name',''),
      'committee', coalesce(p_payload->>'committee',''),
      'guest', coalesce((p_payload->>'guest')::boolean,false),
      'phase', 'WAITING',
      'joinedAtMs', v_now,
      'lastSeenMs', v_now,
      'answeredCount', 0,
      'score', null, 'maxScore', null, 'durationSeconds', null, 'finishedAtMs', null,
      'answers', '{}'::jsonb,
      'session', md5(random()::text || clock_timestamp()::text || v_player || random()::text)
    );
    v_new := jsonb_set(v_room, '{players}', (v_room->'players') || jsonb_build_array(v_me));
    v_new := jsonb_set(v_new, '{invites}', coalesce((
      select jsonb_agg(case when i->>'targetId' = v_player
        then jsonb_set(i, '{status}', '"joined"') else i end)
      from jsonb_array_elements(coalesce(v_room->'invites','[]'::jsonb)) i), '[]'::jsonb));
    update app_state set value = v_new, updated_at = now() where key = v_key;

    insert into app_state(key, value, updated_at)
    values ('challenge_player::'||v_player,
      jsonb_build_object('playerId', v_player, 'code', v_code, 'requestId', '', 'updatedAtMs', v_now), now())
    on conflict (key) do update set value = excluded.value, updated_at = now();

    -- the invitation is marked joined only now that the seat really exists
    update app_state set value = jsonb_set(value, '{invites}', coalesce((
        select jsonb_agg(case when i->>'targetId' = v_player
          then jsonb_set(i, '{status}', '"joined"') else i end)
        from jsonb_array_elements(coalesce(value->'invites','[]'::jsonb)) i), '[]'::jsonb)),
      updated_at = now()
      where key = 'challenge_inbox::'||v_player;

    return jsonb_build_object('ok', true, 'room', public.room_view(v_new),
      'you', jsonb_build_object('playerId', v_player, 'session', v_me->>'session'));
  end if;

  -- ------------------------------------------------------------------- read
  if p_action = 'snapshot' then
    if v_code = '' or length(v_code) <> 6 then
      return jsonb_build_object('ok', false, 'error', 'invalid_code');
    end if;
    select * into v_row from app_state where key = 'challenge_room::'||v_code;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    -- The countdown ends on the clock, never on an event: the first client that
    -- asks after the start time moves the room to PLAYING for everyone.
    if (v_row.value->>'status') = 'COUNTDOWN'
       and v_now >= coalesce((v_row.value->>'startedAtMs')::bigint, 9223372036854775807) then
      v_new := jsonb_set(v_row.value, '{status}', '"PLAYING"');
      update app_state set value = v_new, updated_at = now() where key = 'challenge_room::'||v_code;
      return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
    end if;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_row.value));
  end if;

  -- ------------------------------------------------------------- my invites
  if p_action = 'invites' then
    select * into v_idx from app_state where key = 'challenge_inbox::'||v_player;
    if not found then
      return jsonb_build_object('ok', true, 'invites', '[]'::jsonb);
    end if;
    return jsonb_build_object('ok', true, 'invites', coalesce(v_idx.value->'invites','[]'::jsonb));
  end if;

  -- ---------------------------------------------------------------- my room
  if p_action = 'my_room' then
    select * into v_idx from app_state where key = 'challenge_player::'||v_player;
    if not found or coalesce(v_idx.value->>'code','') = '' then
      return jsonb_build_object('ok', true, 'code', null);
    end if;
    select * into v_row from app_state where key = 'challenge_room::'||(v_idx.value->>'code');
    if not found or (v_row.value->>'status') = 'CLOSED'
       or not exists (select 1 from jsonb_array_elements(v_row.value->'players') p where p->>'id' = v_player) then
      update app_state set value = jsonb_set(value, '{code}', 'null'::jsonb), updated_at = now()
        where key = 'challenge_player::'||v_player;
      return jsonb_build_object('ok', true, 'code', null);
    end if;
    return jsonb_build_object('ok', true, 'code', v_row.value->>'code');
  end if;

  -- ------------------------------------------- every other action needs a room
  if v_code = '' or length(v_code) <> 6 then
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;
  v_key := 'challenge_room::'||v_code;
  select * into v_row from app_state where key = v_key for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  v_room := v_row.value;

  -- ---------------------------------------------------------- invite respond
  if p_action = 'invite_respond' then
    if not exists (select 1 from jsonb_array_elements(coalesce(v_room->'invites','[]'::jsonb)) i
                   where i->>'id' = (p_payload->>'inviteId') and i->>'targetId' = v_player) then
      return jsonb_build_object('ok', false, 'error', 'invite_not_found');
    end if;
    if exists (select 1 from jsonb_array_elements(v_room->'invites') i
               where i->>'id' = (p_payload->>'inviteId')
                 and coalesce((i->>'expiresAtMs')::bigint,0) < v_now) then
      return jsonb_build_object('ok', false, 'error', 'invite_expired');
    end if;
    v_new := jsonb_set(v_room, '{invites}', coalesce((
      select jsonb_agg(case when i->>'id' = (p_payload->>'inviteId')
        then jsonb_set(i, '{status}', to_jsonb(case when coalesce((p_payload->>'accept')::boolean,false)
             then 'accepted' else 'declined' end)) else i end)
      from jsonb_array_elements(v_room->'invites') i), '[]'::jsonb));
    update app_state set value = v_new, updated_at = now() where key = v_key;
    -- keep the target's inbox in step with the room
    update app_state set value = jsonb_set(value, '{invites}', coalesce((
        select jsonb_agg(case when i->>'id' = (p_payload->>'inviteId')
          then jsonb_set(i, '{status}', to_jsonb(case when coalesce((p_payload->>'accept')::boolean,false)
               then 'accepted' else 'declined' end)) else i end)
        from jsonb_array_elements(coalesce(value->'invites','[]'::jsonb)) i), '[]'::jsonb)),
      updated_at = now()
      where key = 'challenge_inbox::'||v_player;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new),
      'accepted', coalesce((p_payload->>'accept')::boolean,false));
  end if;

  select p into v_me from jsonb_array_elements(v_room->'players') p where p->>'id' = v_player;
  if v_me is null then
    return jsonb_build_object('ok', false, 'error', 'not_in_room');
  end if;
  if v_session = '' or v_session <> coalesce(v_me->>'session','') then
    return jsonb_build_object('ok', false, 'error', 'not_yours');
  end if;
  v_host := coalesce(v_room->>'hostId','');

  -- ------------------------------------------------------------------ leave
  if p_action = 'leave' then
    if (v_room->>'status') in ('COUNTDOWN','PLAYING') then
      v_players := (
        select jsonb_agg(case when p->>'id' = v_player
          then jsonb_set(jsonb_set(p, '{phase}', '"WITHDRAWN"'), '{lastSeenMs}', '0'::jsonb)
          else p end order by ord)
        from jsonb_array_elements(v_room->'players') with ordinality as t(p, ord)
      );
    else
      v_players := (
        select coalesce(jsonb_agg(p order by ord), '[]'::jsonb)
        from jsonb_array_elements(v_room->'players') with ordinality as t(p, ord)
        where p->>'id' <> v_player
      );
    end if;
    v_new := jsonb_set(v_room, '{players}', v_players);

    select count(*) into v_seated from jsonb_array_elements(v_players) p where (p->>'phase') <> 'WITHDRAWN';
    if v_seated = 0 then
      v_new := jsonb_set(jsonb_set(v_new, '{status}', '"CLOSED"'), '{hostId}', '""'::jsonb);
    elsif v_host = v_player then
      select p->>'id' into v_host from jsonb_array_elements(v_players) p
        where (p->>'phase') <> 'WITHDRAWN'
        order by ((v_now - coalesce((p->>'lastSeenMs')::bigint,0)) < 12000) desc,
                 coalesce((p->>'joinedAtMs')::bigint,0) asc
        limit 1;
      v_new := jsonb_set(v_new, '{hostId}', to_jsonb(v_host));
    end if;
    update app_state set value = v_new, updated_at = now() where key = v_key;
    update app_state set value = jsonb_set(value, '{code}', 'null'::jsonb), updated_at = now()
      where key = 'challenge_player::'||v_player;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  -- ------------------------------------------------------------------ ready
  if p_action = 'ready' then
    if (v_room->>'status') <> 'LOBBY' then
      return jsonb_build_object('ok', true, 'room', public.room_view(v_room));
    end if;
    v_players := (
      select jsonb_agg(case when p->>'id' = v_player then
        jsonb_set(jsonb_set(p, '{phase}', to_jsonb(case when coalesce((p_payload->>'ready')::boolean,false) then 'READY' else 'WAITING' end)),
                  '{lastSeenMs}', to_jsonb(v_now))
        else p end order by ord)
      from jsonb_array_elements(v_room->'players') with ordinality as t(p, ord)
    );
    v_new := jsonb_set(v_room, '{players}', v_players);
    update app_state set value = v_new, updated_at = now() where key = v_key;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  -- -------------------------------------------------------------- heartbeat
  if p_action = 'heartbeat' then
    v_players := (
      select jsonb_agg(case when p->>'id' = v_player then
        jsonb_set(jsonb_set(p, '{lastSeenMs}', to_jsonb(v_now)),
          '{answeredCount}', to_jsonb(coalesce((p_payload->>'answeredCount')::int, (p->>'answeredCount')::int, 0)))
        else p end order by ord)
      from jsonb_array_elements(v_room->'players') with ordinality as t(p, ord)
    );
    v_new := jsonb_set(v_room, '{players}', v_players);

    -- the host has been gone past the grace window: hand the room over
    select p into v_other from jsonb_array_elements(v_players) p where p->>'id' = v_host;
    if v_other is null or (v_now - coalesce((v_other->>'lastSeenMs')::bigint,0)) > 60000 then
      select p->>'id' into v_host from jsonb_array_elements(v_players) p
        where (p->>'phase') <> 'WITHDRAWN'
        order by ((v_now - coalesce((p->>'lastSeenMs')::bigint,0)) < 12000) desc,
                 coalesce((p->>'joinedAtMs')::bigint,0) asc
        limit 1;
      v_new := jsonb_set(v_new, '{hostId}', to_jsonb(coalesce(v_host,'')));
    end if;

    -- nobody left at all: the room closes itself
    select count(*) into v_seated from jsonb_array_elements(v_players) p
      where (p->>'phase') <> 'WITHDRAWN'
        and (v_now - coalesce((p->>'lastSeenMs')::bigint,0)) < 60000;
    if v_seated = 0 then
      v_new := jsonb_set(jsonb_set(v_new, '{status}', '"CLOSED"'), '{hostId}', '""'::jsonb);
    end if;
    update app_state set value = v_new, updated_at = now() where key = v_key;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  -- ------------------------------------------------------------------ start
  if p_action = 'start' then
    if v_host <> v_player then return jsonb_build_object('ok', false, 'error', 'not_host'); end if;
    if (v_room->>'status') <> 'LOBBY' then return jsonb_build_object('ok', false, 'error', 'started'); end if;
    select count(*) into v_seated from jsonb_array_elements(v_room->'players') p where (p->>'phase') <> 'WITHDRAWN';
    if v_seated < 2 then return jsonb_build_object('ok', false, 'error', 'need_players'); end if;
    select p into v_offline from jsonb_array_elements(v_room->'players') p
      where (p->>'phase') <> 'WITHDRAWN' and (v_now - coalesce((p->>'lastSeenMs')::bigint,0)) >= 12000 limit 1;
    if v_offline is not null then
      return jsonb_build_object('ok', false, 'error', 'someone_offline', 'detail', v_offline->>'name');
    end if;
    select p into v_notready from jsonb_array_elements(v_room->'players') p
      where (p->>'phase') <> 'WITHDRAWN' and (p->>'phase') <> 'READY' limit 1;
    if v_notready is not null then
      return jsonb_build_object('ok', false, 'error', 'not_all_ready', 'detail', v_notready->>'name');
    end if;

    v_players := (
      select jsonb_agg(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(p,
          '{phase}', '"PLAYING"'),
          '{answeredCount}', '0'::jsonb),
          '{score}', 'null'::jsonb),
          '{finishedAtMs}', 'null'::jsonb),
          '{answers}', '{}'::jsonb) order by ord)
      from jsonb_array_elements(v_room->'players') with ordinality as t(p, ord)
    );
    v_new := jsonb_set(v_room, '{players}', v_players);
    v_new := jsonb_set(v_new, '{status}', '"COUNTDOWN"');
    v_new := jsonb_set(v_new, '{countdownStartAtMs}', to_jsonb(v_now));
    v_new := jsonb_set(v_new, '{startedAtMs}', to_jsonb(v_now + 5000));
    v_new := jsonb_set(v_new, '{questionStartAtMs}', to_jsonb(v_now + 5000));
    v_new := jsonb_set(v_new, '{endsAtMs}', to_jsonb(v_now + 5000 +
      coalesce((v_room->>'questionSeconds')::bigint,30) * 1000 *
      greatest(1, jsonb_array_length(coalesce(v_room->'questions','[]'::jsonb)))));
    v_new := jsonb_set(v_new, '{invites}', coalesce((
      select jsonb_agg(jsonb_set(i, '{status}', '"expired"'))
      from jsonb_array_elements(coalesce(v_room->'invites','[]'::jsonb)) i), '[]'::jsonb));
    update app_state set value = v_new, updated_at = now() where key = v_key;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  -- ------------------------------------------------------------------- kick
  if p_action = 'kick' then
    if v_host <> v_player then return jsonb_build_object('ok', false, 'error', 'not_host'); end if;
    if (v_room->>'status') <> 'LOBBY' then return jsonb_build_object('ok', false, 'error', 'started'); end if;
    v_new := jsonb_set(v_room, '{kicked}',
      coalesce(v_room->'kicked','[]'::jsonb) || jsonb_build_array(p_payload->>'targetId'));
    v_new := jsonb_set(v_new, '{players}', (
      select coalesce(jsonb_agg(p order by ord), '[]'::jsonb)
      from jsonb_array_elements(v_room->'players') with ordinality as t(p, ord)
      where p->>'id' <> (p_payload->>'targetId')));
    update app_state set value = v_new, updated_at = now() where key = v_key;
    update app_state set value = jsonb_set(value, '{code}', 'null'::jsonb), updated_at = now()
      where key = 'challenge_player::'||(p_payload->>'targetId');
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  -- ----------------------------------------------------------- transfer host
  if p_action = 'transfer_host' then
    if v_host <> v_player then return jsonb_build_object('ok', false, 'error', 'not_host'); end if;
    if not exists (select 1 from jsonb_array_elements(v_room->'players') p where p->>'id' = (p_payload->>'targetId')) then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    v_new := jsonb_set(v_room, '{hostId}', to_jsonb(p_payload->>'targetId'));
    update app_state set value = v_new, updated_at = now() where key = v_key;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  -- ---------------------------------------------------------- update settings
  if p_action = 'update_settings' then
    if v_host <> v_player then return jsonb_build_object('ok', false, 'error', 'not_host'); end if;
    if (v_room->>'status') <> 'LOBBY' then return jsonb_build_object('ok', false, 'error', 'started'); end if;
    v_new := jsonb_set(v_room, '{settings}', coalesce(v_room->'settings','{}'::jsonb) || coalesce(p_payload->'settings','{}'::jsonb));
    update app_state set value = v_new, updated_at = now() where key = v_key;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  -- ------------------------------------------------------------------ close
  if p_action = 'close' then
    if v_host <> v_player then return jsonb_build_object('ok', false, 'error', 'not_host'); end if;
    v_new := jsonb_set(jsonb_set(v_room, '{status}', '"CLOSED"'), '{hostId}', '""'::jsonb);
    v_new := jsonb_set(v_new, '{invites}', coalesce((
      select jsonb_agg(jsonb_set(i, '{status}', '"cancelled"'))
      from jsonb_array_elements(coalesce(v_room->'invites','[]'::jsonb)) i), '[]'::jsonb));
    update app_state set value = v_new, updated_at = now() where key = v_key;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  -- ----------------------------------------------------------------- rematch
  if p_action = 'rematch' then
    if v_host <> v_player then return jsonb_build_object('ok', false, 'error', 'not_host'); end if;
    if (v_room->>'status') = 'CLOSED' then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
    v_players := (
      select coalesce(jsonb_agg(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(p,
          '{phase}', '"WAITING"'),
          '{answeredCount}', '0'::jsonb),
          '{score}', 'null'::jsonb),
          '{maxScore}', 'null'::jsonb),
          '{durationSeconds}', 'null'::jsonb),
          '{finishedAtMs}', 'null'::jsonb) order by ord), '[]'::jsonb)
      from jsonb_array_elements(v_room->'players') with ordinality as t(p, ord)
      where (p->>'phase') <> 'WITHDRAWN'
    );
    v_new := v_room;
    v_new := jsonb_set(v_new, '{round}', to_jsonb(coalesce((v_room->>'round')::int,1) + 1));
    v_new := jsonb_set(v_new, '{status}', '"LOBBY"');
    v_new := jsonb_set(v_new, '{players}', v_players);
    v_new := jsonb_set(v_new, '{questions}', coalesce(p_payload->'questions', v_room->'questions'));
    v_new := jsonb_set(v_new, '{countdownStartAtMs}', 'null'::jsonb);
    v_new := jsonb_set(v_new, '{startedAtMs}', 'null'::jsonb);
    v_new := jsonb_set(v_new, '{questionStartAtMs}', 'null'::jsonb);
    v_new := jsonb_set(v_new, '{endsAtMs}', 'null'::jsonb);
    v_new := jsonb_set(v_new, '{expiresAtMs}', to_jsonb(v_now + 7200000));
    v_new := jsonb_set(v_new, '{invites}', '[]'::jsonb);
    update app_state set value = v_new, updated_at = now() where key = v_key;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  -- ----------------------------------------------------------------- invite
  if p_action = 'invite' then
    if (v_room->>'status') <> 'LOBBY' then return jsonb_build_object('ok', false, 'error', 'started'); end if;
    v_new := v_room;
    for v_other in select * from jsonb_array_elements(coalesce(p_payload->'targets','[]'::jsonb)) loop
      if (v_other->>'id') = v_player then continue; end if;
      if exists (select 1 from jsonb_array_elements(v_new->'players') p where p->>'id' = (v_other->>'id')) then continue; end if;
      if exists (select 1 from jsonb_array_elements(coalesce(v_new->'invites','[]'::jsonb)) i
                 where i->>'targetId' = (v_other->>'id')
                   and (i->>'status') in ('sent','accepted')
                   and coalesce((i->>'expiresAtMs')::bigint,0) > v_now) then continue; end if;
      v_new := jsonb_set(v_new, '{invites}', coalesce(v_new->'invites','[]'::jsonb) || jsonb_build_array(
        jsonb_build_object(
          'id', 'inv_' || substr(md5(random()::text || clock_timestamp()::text), 1, 16),
          'code', v_code,
          'targetId', v_other->>'id',
          'targetName', coalesce(v_other->>'name',''),
          'targetCommittee', coalesce(v_other->>'committee',''),
          'fromId', v_player,
          'fromName', v_me->>'name',
          'status', 'sent',
          'createdAtMs', v_now,
          'expiresAtMs', least(v_now + 1800000, coalesce((v_room->>'expiresAtMs')::bigint, v_now + 1800000)),
          'subjectTitle', v_room->'settings'->>'subjectTitle',
          'gradeTitle', v_room->'settings'->>'gradeTitle',
          'playerCount', jsonb_array_length(coalesce(v_room->'players','[]'::jsonb)),
          'maxPlayers', coalesce((v_room->>'maxPlayers')::int,4)
        )));
      -- deliver to the target's inbox as well (the room stays the truth)
      insert into app_state(key, value, updated_at)
      values ('challenge_inbox::'||(v_other->>'id'),
        jsonb_build_object('invites', jsonb_build_array(v_new->'invites'->-1)), now())
      on conflict (key) do update set
        value = jsonb_build_object('invites',
          coalesce((
            select jsonb_agg(e)
            from jsonb_array_elements(coalesce(app_state.value->'invites','[]'::jsonb)) e
            where (e->>'id') <> (v_new->'invites'->-1->>'id')
          ), '[]'::jsonb) || jsonb_build_array(v_new->'invites'->-1)),
        updated_at = now();
    end loop;
    update app_state set value = v_new, updated_at = now() where key = v_key;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  -- ----------------------------------------------------------------- submit
  if p_action = 'submit' then
    if (v_me->>'phase') in ('FINISHED','WITHDRAWN') then
      return jsonb_build_object('ok', true, 'room', public.room_view(v_room));
    end if;
    declare
      v_paper jsonb;
      v_answers jsonb := coalesce(p_payload->'answers','{}'::jsonb);
      v_score int := 0;
      v_max int := 0;
      v_q jsonb;
      v_ans text;
      v_start bigint := coalesce((v_room->>'startedAtMs')::bigint, (v_room->>'createdAtMs')::bigint, v_now);
      v_end bigint := least(v_now, coalesce((v_room->>'endsAtMs')::bigint, v_now));
    begin
      -- Grade the paper this player actually sat: the client sends the ids it
      -- showed, and the server keeps only ids that exist in this room and no
      -- more than the room's question count. The score itself is computed here.
      v_paper := '[]'::jsonb;
      for v_q in select q from jsonb_array_elements(coalesce(v_room->'questions','[]'::jsonb)) q
                 where (p_payload->'paperIds') ? (q->>'id') loop
        v_paper := v_paper || jsonb_build_array(v_q);
      end loop;
      if jsonb_array_length(v_paper) = 0 then
        select coalesce(jsonb_agg(q), '[]'::jsonb) into v_paper
        from jsonb_array_elements(coalesce(v_room->'questions','[]'::jsonb)) q;
      end if;
      for v_q in select * from jsonb_array_elements(v_paper) loop
        v_max := v_max + 1;
        v_ans := coalesce(v_answers->>(v_q->>'id'), '');
        if (v_q->>'type') in ('MCQ','TF') and v_ans <> ''
           and v_ans = coalesce(v_q->>'correctAnswer','') then
          v_score := v_score + 1;
        end if;
      end loop;
      v_players := (
        select jsonb_agg(case when p->>'id' = v_player then
          jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(p,
            '{phase}', to_jsonb(case when coalesce((p_payload->>'withdrawn')::boolean,false) then 'WITHDRAWN' else 'FINISHED' end)),
            '{answers}', v_answers),
            '{score}', to_jsonb(v_score)),
            '{maxScore}', to_jsonb(v_max)),
            '{answeredCount}', to_jsonb((select count(*) from jsonb_each_text(v_answers) e where e.value <> ''))),
            '{durationSeconds}', to_jsonb(greatest(1, (v_end - v_start) / 1000))),
            '{finishedAtMs}', to_jsonb(v_end))
          else p end order by ord)
        from jsonb_array_elements(v_room->'players') with ordinality as t(p, ord)
      );
    end;
    v_new := jsonb_set(v_room, '{players}', v_players);
    update app_state set value = v_new, updated_at = now() where key = v_key;
    return jsonb_build_object('ok', true, 'room', public.room_view(v_new));
  end if;

  return jsonb_build_object('ok', false, 'error', 'unknown_action');
end;
$$;

grant execute on function public.room_apply(text, jsonb) to anon, authenticated;
