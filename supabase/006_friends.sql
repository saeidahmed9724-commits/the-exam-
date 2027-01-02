-- ============================================================================
-- Friends system.
--
-- Identity: every student keeps the profile key the site already uses
-- (<committee>_<hex name>) and gets a stable, server-issued Friend ID
-- (EX-123456) plus a row in friend_users. Nothing that exists today is
-- deleted: the old friendship rows under app_state are imported by
-- friends_migrate_legacy() and the old keys stay where they are.
--
-- All reads and writes go through public.friends_api(); the tables are closed
-- to the public key (RLS on, no policies, no grants), so the only way in is the
-- SECURITY DEFINER function, which checks who is asking on every action.
--
-- Safe to run more than once.
-- ============================================================================

-- ---------------------------------------------------------------- tables ----
create table if not exists public.friend_users (
  profile_key      text primary key,
  friend_id        text not null unique,
  name             text not null default '',
  committee        text not null default '',
  avatar           text not null default '',
  created_ms       bigint not null default 0,
  updated_ms       bigint not null default 0,
  last_seen_ms     bigint not null default 0,
  presence_state   text not null default 'offline',
  presence_room    text not null default '',
  presence_visible boolean not null default true,
  allow_requests   text not null default 'everyone',
  allow_invites    text not null default 'everyone',
  notify_prefs     jsonb not null default '{}'::jsonb
);

create table if not exists public.friend_edges (
  user_key   text not null,
  friend_key text not null,
  created_ms bigint not null default 0,
  favorite   boolean not null default false,
  muted      boolean not null default false,
  primary key (user_key, friend_key)
);

create table if not exists public.friend_requests (
  id           uuid primary key default gen_random_uuid(),
  from_key     text not null,
  to_key       text not null,
  status       text not null default 'pending',
  created_ms   bigint not null default 0,
  responded_ms bigint
);

create unique index if not exists friend_requests_pending_uniq
  on public.friend_requests (from_key, to_key) where status = 'pending';
create index if not exists friend_requests_to_idx
  on public.friend_requests (to_key, status, created_ms desc);

create table if not exists public.friend_blocks (
  blocker_key text not null,
  blocked_key text not null,
  created_ms  bigint not null default 0,
  primary key (blocker_key, blocked_key)
);

create table if not exists public.friend_invites (
  id             uuid primary key default gen_random_uuid(),
  from_key       text not null,
  to_key         text not null,
  room_code      text not null default '',
  room_invite_id text not null default '',
  status         text not null default 'pending',
  created_ms     bigint not null default 0,
  responded_ms   bigint
);
create index if not exists friend_invites_to_idx on public.friend_invites (to_key, created_ms desc);

create table if not exists public.friend_notifications (
  id         uuid primary key default gen_random_uuid(),
  user_key   text not null,
  type       text not null,
  payload    jsonb not null default '{}'::jsonb,
  created_ms bigint not null default 0,
  read_ms    bigint
);
create index if not exists friend_notifications_user_idx
  on public.friend_notifications (user_key, created_ms desc);

create table if not exists public.friend_join_requests (
  id           uuid primary key default gen_random_uuid(),
  room_code    text not null,
  from_key     text not null,
  host_key     text not null,
  status       text not null default 'pending',
  created_ms   bigint not null default 0,
  responded_ms bigint
);
create index if not exists friend_join_requests_host_idx
  on public.friend_join_requests (host_key, status, created_ms desc);

-- Closed by default: only friends_api() (security definer) reaches these.
alter table public.friend_users          enable row level security;
alter table public.friend_edges          enable row level security;
alter table public.friend_requests       enable row level security;
alter table public.friend_blocks         enable row level security;
alter table public.friend_invites        enable row level security;
alter table public.friend_notifications  enable row level security;
alter table public.friend_join_requests  enable row level security;

revoke all on public.friend_users         from anon, authenticated;
revoke all on public.friend_edges         from anon, authenticated;
revoke all on public.friend_requests      from anon, authenticated;
revoke all on public.friend_blocks        from anon, authenticated;
revoke all on public.friend_invites       from anon, authenticated;
revoke all on public.friend_notifications from anon, authenticated;
revoke all on public.friend_join_requests from anon, authenticated;

-- --------------------------------------------------------------- helpers ----
create or replace function public.friend_now()
returns bigint language sql stable as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;

create or replace function public.friend_make_id()
returns text language plpgsql volatile as $$
declare
  v_id  text;
  v_try int := 0;
begin
  loop
    v_id := 'EX-' || lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    exit when not exists (select 1 from public.friend_users u where u.friend_id = v_id);
    v_try := v_try + 1;
    if v_try > 40 then
      v_id := 'EX-' || upper(substr(md5(random()::text), 1, 6));
      exit;
    end if;
  end loop;
  return v_id;
end $$;

create or replace function public.friend_ensure(p_key text, p_name text, p_committee text)
returns public.friend_users language plpgsql volatile security definer set search_path = public as $$
declare v_row public.friend_users;
begin
  if coalesce(p_key, '') = '' then raise exception 'friend_key_required'; end if;
  select * into v_row from public.friend_users where profile_key = p_key;
  if found then
    if coalesce(p_name, '') <> '' and (v_row.name <> p_name or v_row.committee <> coalesce(p_committee, '')) then
      update public.friend_users
         set name = p_name, committee = coalesce(p_committee, ''), updated_ms = public.friend_now()
       where profile_key = p_key;
      select * into v_row from public.friend_users where profile_key = p_key;
    end if;
    return v_row;
  end if;
  insert into public.friend_users (profile_key, friend_id, name, committee, created_ms, updated_ms)
  values (p_key, public.friend_make_id(), coalesce(p_name, ''), coalesce(p_committee, ''), public.friend_now(), public.friend_now())
  on conflict (profile_key) do nothing;
  select * into v_row from public.friend_users where profile_key = p_key;
  return v_row;
end $$;

create or replace function public.friend_state_of(p_last_seen bigint, p_state text, p_visible boolean)
returns text language sql stable as $$
  select case
    when not coalesce(p_visible, true) then 'hidden'
    when coalesce(p_last_seen, 0) < public.friend_now() - 25000 then 'offline'
    when coalesce(p_state, '') = '' then 'online'
    else p_state
  end;
$$;

create or replace function public.friend_blocked(p_a text, p_b text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friend_blocks b
     where (b.blocker_key = p_a and b.blocked_key = p_b)
        or (b.blocker_key = p_b and b.blocked_key = p_a)
  );
$$;

create or replace function public.friend_are_friends(p_a text, p_b text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friend_edges e where e.user_key = p_a and e.friend_key = p_b);
$$;

create or replace function public.friend_notify(p_user text, p_type text, p_payload jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  insert into public.friend_notifications (user_key, type, payload, created_ms)
  values (p_user, p_type, coalesce(p_payload, '{}'::jsonb), public.friend_now());
end $$;

-- One row per player per finished challenge, straight from the rooms the
-- engine already keeps. No duplicated results table to drift out of step.
create or replace view public.friend_match_rows as
  select
    r.key                                        as room_key,
    coalesce(r.value->>'code', '')               as code,
    coalesce((p.value->>'finishedAtMs')::bigint, 0) as finished_ms,
    p.value->>'id'                               as player_key,
    coalesce(p.value->>'name', '')               as player_name,
    coalesce((p.value->>'score')::int, 0)        as score,
    coalesce((p.value->>'maxScore')::int, 0)     as max_score,
    coalesce((p.value->>'phase'), '')            as phase
  from public.app_state r
  cross join lateral jsonb_array_elements(coalesce(r.value->'players', '[]'::jsonb)) p
  where r.key like 'challenge_room::%'
    and (p.value->>'phase') in ('FINISHED', 'WITHDRAWN')
    and coalesce((p.value->>'finishedAtMs')::bigint, 0) > 0;

-- ------------------------------------------------------- legacy migration ----
-- The friendships that exist today live in app_state as
-- challenge_invite::friends::<key> and challenge_invite::freq::<key>. They are
-- copied into the new tables (both directions) and the old keys are left alone,
-- so nothing is lost if this runs twice or needs to be reverted.
create or replace function public.friends_migrate_legacy()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  r        record;
  v_key    text;
  v_entry  jsonb;
  v_users  int := 0;
  v_edges  int := 0;
  v_reqs   int := 0;
begin
  -- directory rows first, so names and committees are known
  for r in select key, value from public.app_state where key like 'student_profile::%' loop
    v_key := substr(r.key, length('student_profile::') + 1);
    if coalesce(r.value->>'name', '') <> '' then
      perform public.friend_ensure(v_key, r.value->>'name', coalesce(r.value->>'committee', ''));
      v_users := v_users + 1;
    end if;
  end loop;

  -- accepted friendships
  for r in select key, value from public.app_state where key like 'challenge_invite::friends::%' loop
    v_key := substr(r.key, length('challenge_invite::friends::') + 1);
    if jsonb_typeof(r.value) = 'array' then
      for v_entry in select * from jsonb_array_elements(r.value) loop
        if coalesce(v_entry->>'profileKey', '') <> '' and (v_entry->>'profileKey') <> v_key then
          perform public.friend_ensure(v_key, '', '');
          perform public.friend_ensure(v_entry->>'profileKey', coalesce(v_entry->>'name', ''), coalesce(v_entry->>'committee', ''));
          insert into public.friend_edges (user_key, friend_key, created_ms)
          values (v_key, v_entry->>'profileKey', coalesce((v_entry->>'addedAt')::bigint, public.friend_now()))
          on conflict do nothing;
          insert into public.friend_edges (user_key, friend_key, created_ms)
          values (v_entry->>'profileKey', v_key, coalesce((v_entry->>'addedAt')::bigint, public.friend_now()))
          on conflict do nothing;
          v_edges := v_edges + 1;
        end if;
      end loop;
    end if;
  end loop;

  -- pending requests
  for r in select key, value from public.app_state where key like 'challenge_invite::freq::%' loop
    v_key := substr(r.key, length('challenge_invite::freq::') + 1);
    if jsonb_typeof(r.value) = 'array' then
      for v_entry in select * from jsonb_array_elements(r.value) loop
        if coalesce(v_entry->>'fromProfileKey', '') <> '' and (v_entry->>'fromProfileKey') <> v_key
           and not public.friend_are_friends(v_key, v_entry->>'fromProfileKey') then
          perform public.friend_ensure(v_key, '', '');
          perform public.friend_ensure(v_entry->>'fromProfileKey', coalesce(v_entry->>'fromName', ''), coalesce(v_entry->>'fromCommittee', ''));
          insert into public.friend_requests (from_key, to_key, status, created_ms)
          values (v_entry->>'fromProfileKey', v_key, 'pending', public.friend_now())
          on conflict do nothing;
          v_reqs := v_reqs + 1;
        end if;
      end loop;
    end if;
  end loop;

  return jsonb_build_object('users', v_users, 'edges', v_edges, 'requests', v_reqs,
                            'total_users', (select count(*) from public.friend_users),
                            'total_edges', (select count(*) from public.friend_edges));
end $$;

-- ------------------------------------------------------------- the API ----
create or replace function public.friends_api(p_action text, p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_now       bigint := public.friend_now();
  v_me_key    text := coalesce(p_payload->>'me', '');
  v_other_key text := coalesce(p_payload->>'other', '');
  v_me        public.friend_users;
  v_other     public.friend_users;
  v_req       public.friend_requests;
  v_inv       public.friend_invites;
  v_jr        public.friend_join_requests;
  v_entry     jsonb;
  v_list      jsonb;
  v_room      jsonb;
  v_res       jsonb;
  v_q         text;
  v_privacy   text;
  v_status    text;
  v_count     int;
  v_i         int;
  v_since     bigint;
  v_matches   int;
  v_wins      int;
  v_losses    int;
  v_draws     int;
  v_streak    int := 0;
  v_best      int := 0;
  v_row       record;
  v_take      boolean := coalesce((p_payload->>'accept')::boolean, false);
  v_room_code text := regexp_replace(coalesce(p_payload->>'roomCode', p_payload->>'code', ''), '[^0-9]', '', 'g');
begin
  if coalesce(p_action, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'unknown_action');
  end if;

  if p_action = 'migrate' then
    return jsonb_build_object('ok', true, 'result', public.friends_migrate_legacy());
  end if;

  if v_me_key = '' then
    return jsonb_build_object('ok', false, 'error', 'no_identity');
  end if;
  v_me := public.friend_ensure(v_me_key, coalesce(p_payload->>'name', ''), coalesce(p_payload->>'committee', ''));

  -- ------------------------------------------------------------------- me
  if p_action = 'me' or p_action = 'presence' then
    update public.friend_users
       set last_seen_ms = v_now,
           presence_state = coalesce(nullif(p_payload->>'state', ''), presence_state),
           presence_room = coalesce(p_payload->>'room', presence_room),
           updated_ms = v_now
     where profile_key = v_me_key;
    select * into v_me from public.friend_users where profile_key = v_me_key;
    return jsonb_build_object(
      'ok', true,
      'user', jsonb_build_object(
        'profileKey', v_me.profile_key, 'friendId', v_me.friend_id,
        'name', v_me.name, 'committee', v_me.committee, 'avatar', v_me.avatar,
        'presenceVisible', v_me.presence_visible,
        'allowRequests', v_me.allow_requests, 'allowInvites', v_me.allow_invites,
        'notifyPrefs', v_me.notify_prefs,
        'presence', public.friend_state_of(v_me.last_seen_ms, v_me.presence_state, v_me.presence_visible)),
      'counts', jsonb_build_object(
        'friends', (select count(*) from public.friend_edges where user_key = v_me_key),
        'incoming', (select count(*) from public.friend_requests where to_key = v_me_key and status = 'pending'),
        'outgoing', (select count(*) from public.friend_requests where from_key = v_me_key and status = 'pending'),
        'unread', (select count(*) from public.friend_notifications where user_key = v_me_key and read_ms is null),
        'invites', (select count(*) from public.friend_invites i
                      join public.app_state r on r.key = 'challenge_room::' || i.room_code
                     where i.to_key = v_me_key and i.status = 'pending'
                       and coalesce(r.value->>'status','') = 'LOBBY')));
  end if;

  -- --------------------------------------------------------------- search
  if p_action = 'search' then
    v_q := trim(coalesce(p_payload->>'q', ''));
    if length(v_q) < 1 then
      return jsonb_build_object('ok', true, 'results', '[]'::jsonb);
    end if;
    select coalesce(jsonb_agg(x), '[]'::jsonb) into v_list from (
      select jsonb_build_object(
               'profileKey', u.profile_key, 'friendId', u.friend_id,
               'name', u.name, 'committee', u.committee, 'avatar', u.avatar,
               'presence', public.friend_state_of(u.last_seen_ms, u.presence_state, u.presence_visible),
               'relation', case
                 when public.friend_are_friends(v_me_key, u.profile_key) then 'friend'
                 when exists (select 1 from public.friend_requests r where r.from_key = v_me_key and r.to_key = u.profile_key and r.status = 'pending') then 'requested'
                 when exists (select 1 from public.friend_requests r where r.from_key = u.profile_key and r.to_key = v_me_key and r.status = 'pending') then 'incoming'
                 else 'none' end) as x
        from public.friend_users u
       where u.profile_key <> v_me_key
         and not public.friend_blocked(v_me_key, u.profile_key)
         and (upper(u.friend_id) = upper(v_q) or u.name ilike '%' || v_q || '%')
       order by (upper(u.friend_id) = upper(v_q)) desc, u.name
       limit 12) t;
    return jsonb_build_object('ok', true, 'results', v_list);
  end if;

  -- -------------------------------------------------------------- request
  if p_action = 'request' then
    if v_other_key = '' or v_other_key = v_me_key then
      return jsonb_build_object('ok', false, 'error', 'self');
    end if;
    v_other := public.friend_ensure(v_other_key, '', '');
    if public.friend_blocked(v_me_key, v_other_key) then
      return jsonb_build_object('ok', false, 'error', 'blocked');
    end if;
    if public.friend_are_friends(v_me_key, v_other_key) then
      return jsonb_build_object('ok', false, 'error', 'already_friends');
    end if;
    if v_other.allow_requests = 'nobody' then
      return jsonb_build_object('ok', false, 'error', 'not_allowed');
    end if;

    -- they already asked us: this is an acceptance, not a second request
    select * into v_req from public.friend_requests
     where from_key = v_other_key and to_key = v_me_key and status = 'pending' for update;
    if found then
      update public.friend_requests set status = 'accepted', responded_ms = v_now where id = v_req.id;
      insert into public.friend_edges (user_key, friend_key, created_ms)
      values (v_me_key, v_other_key, v_now), (v_other_key, v_me_key, v_now)
      on conflict do nothing;
      perform public.friend_notify(v_other_key, 'friend_accept',
        jsonb_build_object('from', jsonb_build_object('profileKey', v_me.profile_key, 'name', v_me.name, 'friendId', v_me.friend_id)));
      return jsonb_build_object('ok', true, 'status', 'accepted');
    end if;

    insert into public.friend_requests (from_key, to_key, status, created_ms)
    values (v_me_key, v_other_key, 'pending', v_now)
    on conflict do nothing;
    get diagnostics v_i = row_count;
    if v_i = 0 then
      return jsonb_build_object('ok', true, 'status', 'already_asked');
    end if;
    perform public.friend_notify(v_other_key, 'friend_request',
      jsonb_build_object('from', jsonb_build_object(
        'profileKey', v_me.profile_key, 'name', v_me.name, 'committee', v_me.committee,
        'friendId', v_me.friend_id, 'avatar', v_me.avatar),
        'requestId', (select id from public.friend_requests
                       where from_key = v_me_key and to_key = v_other_key and status = 'pending'
                       order by created_ms desc limit 1)));
    return jsonb_build_object('ok', true, 'status', 'sent');
  end if;

  -- -------------------------------------------------------------- respond
  if p_action = 'respond' then
    begin
      select * into v_req from public.friend_requests where id = (p_payload->>'id')::uuid for update;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end;
    if not found or v_req.to_key <> v_me_key then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if v_req.status <> 'pending' then
      return jsonb_build_object('ok', true, 'status', v_req.status);
    end if;
    if v_take then
      update public.friend_requests set status = 'accepted', responded_ms = v_now where id = v_req.id;
      insert into public.friend_edges (user_key, friend_key, created_ms)
      values (v_me_key, v_req.from_key, v_now), (v_req.from_key, v_me_key, v_now)
      on conflict do nothing;
      update public.friend_requests set status = 'cancelled', responded_ms = v_now
       where from_key = v_me_key and to_key = v_req.from_key and status = 'pending';
      perform public.friend_notify(v_req.from_key, 'friend_accept',
        jsonb_build_object('from', jsonb_build_object(
          'profileKey', v_me.profile_key, 'name', v_me.name, 'friendId', v_me.friend_id)));
      return jsonb_build_object('ok', true, 'status', 'accepted');
    end if;
    update public.friend_requests set status = 'declined', responded_ms = v_now where id = v_req.id;
    return jsonb_build_object('ok', true, 'status', 'declined');
  end if;

  -- --------------------------------------------------------------- cancel
  if p_action = 'cancel' then
    begin
      update public.friend_requests set status = 'cancelled', responded_ms = v_now
       where id = (p_payload->>'id')::uuid and from_key = v_me_key and status = 'pending';
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end;
    return jsonb_build_object('ok', true);
  end if;

  -- ----------------------------------------------------------------- list
  if p_action = 'list' then
    select coalesce(jsonb_agg(f), '[]'::jsonb) into v_list from (
      select jsonb_build_object(
               'profileKey', u.profile_key, 'friendId', u.friend_id,
               'name', u.name, 'committee', u.committee, 'avatar', u.avatar,
               'presence', public.friend_state_of(u.last_seen_ms, u.presence_state, u.presence_visible),
               'room', case when public.friend_state_of(u.last_seen_ms, u.presence_state, u.presence_visible) in ('lobby', 'playing') then u.presence_room else '' end,
               'favorite', e.favorite, 'muted', e.muted,
               'lastSeenMs', u.last_seen_ms,
               'rank', case when public.friend_state_of(u.last_seen_ms, u.presence_state, u.presence_visible) = 'offline' then 1 else 0 end) as f
        from public.friend_edges e
        join public.friend_users u on u.profile_key = e.friend_key
       where e.user_key = v_me_key
       order by (case when public.friend_state_of(u.last_seen_ms, u.presence_state, u.presence_visible) = 'offline' then 1 else 0 end), e.favorite desc, u.name) t;

    return jsonb_build_object(
      'ok', true,
      'friends', v_list,
      'incoming', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', r.id, 'createdMs', r.created_ms,
          'profileKey', u.profile_key, 'friendId', u.friend_id,
          'name', u.name, 'committee', u.committee, 'avatar', u.avatar,
          'presence', public.friend_state_of(u.last_seen_ms, u.presence_state, u.presence_visible))
          order by r.created_ms desc)
          from public.friend_requests r
          join public.friend_users u on u.profile_key = r.from_key
         where r.to_key = v_me_key and r.status = 'pending'), '[]'::jsonb),
      'outgoing', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', r.id, 'createdMs', r.created_ms,
          'profileKey', u.profile_key, 'friendId', u.friend_id,
          'name', u.name, 'committee', u.committee, 'avatar', u.avatar)
          order by r.created_ms desc)
          from public.friend_requests r
          join public.friend_users u on u.profile_key = r.to_key
         where r.from_key = v_me_key and r.status = 'pending'), '[]'::jsonb),
      'invites', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', i.id, 'roomCode', i.room_code, 'createdMs', i.created_ms, 'status', i.status,
          'profileKey', u.profile_key, 'name', u.name, 'friendId', u.friend_id,
          'subjectTitle', coalesce(r.value->'settings'->>'subjectTitle', ''),
          'playerCount', coalesce(jsonb_array_length(coalesce(r.value->'players', '[]'::jsonb)), 0),
          'maxPlayers', coalesce((r.value->>'maxPlayers')::int, 4))
          order by i.created_ms desc)
          from public.friend_invites i
          join public.friend_users u on u.profile_key = i.from_key
          left join public.app_state r on r.key = 'challenge_room::' || i.room_code
         where i.to_key = v_me_key and i.status = 'pending'
           and coalesce(r.value->>'status', '') = 'LOBBY'), '[]'::jsonb));
  end if;

  -- --------------------------------------------------------------- remove
  if p_action = 'remove' then
    if v_other_key = '' then return jsonb_build_object('ok', false, 'error', 'no_target'); end if;
    delete from public.friend_edges where (user_key = v_me_key and friend_key = v_other_key)
                                       or (user_key = v_other_key and friend_key = v_me_key);
    update public.friend_requests set status = 'cancelled', responded_ms = v_now
     where status = 'pending'
       and ((from_key = v_me_key and to_key = v_other_key) or (from_key = v_other_key and to_key = v_me_key));
    return jsonb_build_object('ok', true);
  end if;

  -- ---------------------------------------------- favourite / mute / block
  if p_action in ('favorite', 'mute') then
    if v_other_key = '' then return jsonb_build_object('ok', false, 'error', 'no_target'); end if;
    if p_action = 'favorite' then
      update public.friend_edges set favorite = v_take where user_key = v_me_key and friend_key = v_other_key;
    else
      update public.friend_edges set muted = v_take where user_key = v_me_key and friend_key = v_other_key;
    end if;
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'block' then
    if v_other_key = '' or v_other_key = v_me_key then return jsonb_build_object('ok', false, 'error', 'self'); end if;
    perform public.friend_ensure(v_other_key, '', '');
    insert into public.friend_blocks (blocker_key, blocked_key, created_ms)
    values (v_me_key, v_other_key, v_now) on conflict do nothing;
    delete from public.friend_edges where (user_key = v_me_key and friend_key = v_other_key)
                                       or (user_key = v_other_key and friend_key = v_me_key);
    update public.friend_requests set status = 'cancelled', responded_ms = v_now
     where status = 'pending'
       and ((from_key = v_me_key and to_key = v_other_key) or (from_key = v_other_key and to_key = v_me_key));
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'unblock' then
    delete from public.friend_blocks where blocker_key = v_me_key and blocked_key = v_other_key;
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'blocked' then
    return jsonb_build_object('ok', true, 'blocked', coalesce((
      select jsonb_agg(jsonb_build_object('profileKey', u.profile_key, 'name', u.name, 'friendId', u.friend_id))
        from public.friend_blocks b join public.friend_users u on u.profile_key = b.blocked_key
       where b.blocker_key = v_me_key), '[]'::jsonb));
  end if;

  -- -------------------------------------------------------------- privacy
  if p_action = 'privacy' then
    update public.friend_users
       set allow_requests = coalesce(nullif(p_payload->>'allowRequests', ''), allow_requests),
           allow_invites  = coalesce(nullif(p_payload->>'allowInvites', ''), allow_invites),
           presence_visible = coalesce((p_payload->>'presenceVisible')::boolean, presence_visible),
           notify_prefs = coalesce(p_payload->'notifyPrefs', notify_prefs),
           updated_ms = v_now
     where profile_key = v_me_key;
    return jsonb_build_object('ok', true);
  end if;

  -- --------------------------------------------------------------- recent
  if p_action = 'recent' then
    select coalesce(jsonb_agg(x order by x->>'lastMs' desc), '[]'::jsonb) into v_list from (
      select jsonb_build_object(
               'profileKey', opp.player_key, 'name', coalesce(u.name, opp.name),
               'friendId', coalesce(u.friend_id, ''), 'avatar', coalesce(u.avatar, ''),
               'lastMs', opp.last_ms, 'matches', opp.matches,
               'lastResult', (
                 select case when m2.score > o2.score then 'win'
                             when m2.score < o2.score then 'loss' else 'draw' end
                   from public.friend_match_rows o2
                   join public.friend_match_rows m2 on m2.room_key = o2.room_key and m2.player_key = v_me_key
                  where o2.player_key = opp.player_key
                  order by o2.finished_ms desc limit 1),
               'isFriend', public.friend_are_friends(v_me_key, opp.player_key),
               'presence', case when u.profile_key is null then 'offline'
                                else public.friend_state_of(u.last_seen_ms, u.presence_state, u.presence_visible) end) as x
        from (
          select o.player_key, max(o.player_name) as name, max(o.finished_ms) as last_ms, count(distinct o.room_key) as matches
            from public.friend_match_rows o
           where o.player_key <> v_me_key
             and o.room_key in (select room_key from public.friend_match_rows where player_key = v_me_key)
           group by o.player_key
           order by max(o.finished_ms) desc
           limit 20) opp
        left join public.friend_users u on u.profile_key = opp.player_key
       where not public.friend_blocked(v_me_key, opp.player_key)) t;
    return jsonb_build_object('ok', true, 'players', v_list);
  end if;

  -- ------------------------------------------------------- head to head
  if p_action = 'h2h' then
    if v_other_key = '' then return jsonb_build_object('ok', false, 'error', 'no_target'); end if;
    select count(*) into v_matches from (
      select m.room_key from public.friend_match_rows m
       join public.friend_match_rows o on o.room_key = m.room_key and o.player_key = v_other_key
      where m.player_key = v_me_key) z;

    select count(*) filter (where my_score > their_score),
           count(*) filter (where my_score < their_score),
           count(*) filter (where my_score = their_score)
      into v_wins, v_losses, v_draws
      from (
        select m.score as my_score, o.score as their_score
          from public.friend_match_rows m
          join public.friend_match_rows o on o.room_key = m.room_key and o.player_key = v_other_key
         where m.player_key = v_me_key) p;

    for v_row in
      select case when m.score > o.score then 'win' when m.score < o.score then 'loss' else 'draw' end as res
        from public.friend_match_rows m
        join public.friend_match_rows o on o.room_key = m.room_key and o.player_key = v_other_key
       where m.player_key = v_me_key
       order by m.finished_ms asc
    loop
      if v_row.res = 'win' then
        v_streak := v_streak + 1;
        if v_streak > v_best then v_best := v_streak; end if;
      else
        v_streak := 0;
      end if;
    end loop;

    return jsonb_build_object('ok', true,
      'other', jsonb_build_object(
        'profileKey', v_other_key,
        'name', coalesce((select name from public.friend_users where profile_key = v_other_key), ''),
        'friendId', coalesce((select friend_id from public.friend_users where profile_key = v_other_key), ''),
        'avatar', coalesce((select avatar from public.friend_users where profile_key = v_other_key), '')),
      'stats', jsonb_build_object(
        'matches', v_matches, 'wins', coalesce(v_wins, 0), 'losses', coalesce(v_losses, 0),
        'draws', coalesce(v_draws, 0),
        'winRate', case when v_matches > 0 then round(100.0 * coalesce(v_wins, 0) / v_matches) else 0 end,
        'bestStreak', v_best,
        'last', coalesce((
          select jsonb_agg(jsonb_build_object('code', x.code, 'finishedMs', x.finished_ms,
                   'myScore', x.my_score, 'theirScore', x.their_score,
                   'result', case when x.my_score > x.their_score then 'win'
                                  when x.my_score < x.their_score then 'loss' else 'draw' end))
          from (select m.code, m.finished_ms, m.score as my_score, o.score as their_score
                  from public.friend_match_rows m
                  join public.friend_match_rows o on o.room_key = m.room_key and o.player_key = v_other_key
                 where m.player_key = v_me_key
                 order by m.finished_ms desc limit 5) x), '[]'::jsonb)));
  end if;

  -- ---------------------------------------------------------- leaderboard
  if p_action = 'leaderboard' then
    v_since := case coalesce(p_payload->>'period', 'week')
                 when 'week' then v_now - 7 * 86400000::bigint
                 when 'month' then v_now - 30 * 86400000::bigint
                 else 0 end;
    select coalesce(jsonb_agg(row_json order by (row_json->>'wins')::int desc, (row_json->>'points')::int desc, row_json->>'name'), '[]'::jsonb)
      into v_list
      from (
        select jsonb_build_object(
                 'profileKey', p.k,
                 'name', coalesce(u.name, ''),
                 'friendId', coalesce(u.friend_id, ''),
                 'isMe', p.k = v_me_key,
                 'presence', case when u.profile_key is null then 'offline'
                                  else public.friend_state_of(u.last_seen_ms, u.presence_state, u.presence_visible) end,
                 'matches', (select count(distinct m.room_key) from public.friend_match_rows m
                              where m.player_key = p.k and m.finished_ms >= v_since),
                 'wins', coalesce((select count(*) from public.friend_match_rows m
                              where m.player_key = p.k and m.finished_ms >= v_since
                                and m.score = (select max(x.score) from public.friend_match_rows x where x.room_key = m.room_key)
                                and (select count(*) from public.friend_match_rows x where x.room_key = m.room_key and x.score = m.score) = 1), 0),
                 'points', coalesce((select sum(m.score) * 10 from public.friend_match_rows m
                              where m.player_key = p.k and m.finished_ms >= v_since), 0)) as row_json
          from (select v_me_key as k
                union
                select friend_key from public.friend_edges where user_key = v_me_key) p
          left join public.friend_users u on u.profile_key = p.k) s;
    return jsonb_build_object('ok', true, 'rows', v_list, 'period', coalesce(p_payload->>'period', 'week'));
  end if;

  -- -------------------------------------------------------- notifications
  if p_action = 'notifications' then
    return jsonb_build_object('ok', true,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', n.id, 'type', n.type, 'payload', n.payload,
          'createdMs', n.created_ms, 'read', n.read_ms is not null)
          order by n.created_ms desc)
          from (select * from public.friend_notifications
                 where user_key = v_me_key order by created_ms desc limit 40) n), '[]'::jsonb),
      'unread', (select count(*) from public.friend_notifications where user_key = v_me_key and read_ms is null));
  end if;

  if p_action = 'notif_read' then
    if coalesce(p_payload->>'id', '') <> '' then
      update public.friend_notifications set read_ms = v_now
       where user_key = v_me_key and id = (p_payload->>'id')::uuid and read_ms is null;
    else
      update public.friend_notifications set read_ms = v_now
       where user_key = v_me_key and read_ms is null;
    end if;
    return jsonb_build_object('ok', true);
  end if;

  -- -------------------------------------------------------- invite to room
  if p_action = 'invite' then
    if v_room_code = '' or length(v_room_code) <> 6 then
      return jsonb_build_object('ok', false, 'error', 'invalid_code');
    end if;
    v_res := public.room_apply('invite', jsonb_build_object(
      'playerId', v_me_key,
      'session', coalesce(p_payload->>'session', ''),
      'code', v_room_code,
      'targets', coalesce(p_payload->'targets', '[]'::jsonb)));
    if not coalesce((v_res->>'ok')::boolean, false) then
      return jsonb_build_object('ok', false, 'error', coalesce(v_res->>'error', 'invite_failed'));
    end if;
    select value into v_room from public.app_state where key = 'challenge_room::' || v_room_code;
    for v_entry in select * from jsonb_array_elements(coalesce(p_payload->'targets', '[]'::jsonb)) loop
      if coalesce(v_entry->>'id', '') = '' or (v_entry->>'id') = v_me_key then continue; end if;
      if public.friend_blocked(v_me_key, v_entry->>'id') then continue; end if;
      if coalesce((select u.allow_invites from public.friend_users u where u.profile_key = v_entry->>'id'), 'everyone') = 'nobody' then
        continue;
      end if;
      insert into public.friend_invites (from_key, to_key, room_code, room_invite_id, status, created_ms)
      values (v_me_key, v_entry->>'id', v_room_code,
        coalesce((select i->>'id' from jsonb_array_elements(coalesce(v_room->'invites', '[]'::jsonb)) i
                   where i->>'targetId' = v_entry->>'id' and i->>'fromId' = v_me_key
                   order by (i->>'createdAtMs')::bigint desc limit 1), ''),
        'pending', v_now);
      perform public.friend_notify(v_entry->>'id', 'challenge_invite',
        jsonb_build_object('roomCode', v_room_code,
          'from', jsonb_build_object('profileKey', v_me.profile_key, 'name', v_me.name, 'friendId', v_me.friend_id),
          'subjectTitle', coalesce(v_room->'settings'->>'subjectTitle', ''),
          'playerCount', coalesce(jsonb_array_length(coalesce(v_room->'players', '[]'::jsonb)), 0),
          'maxPlayers', coalesce((v_room->>'maxPlayers')::int, 4)));
    end loop;
    return jsonb_build_object('ok', true, 'roomCode', v_room_code,
      'sent', (select count(*) from public.friend_invites where from_key = v_me_key and room_code = v_room_code and status = 'pending'));
  end if;

  if p_action = 'invite_respond' then
    begin
      select * into v_inv from public.friend_invites where id = (p_payload->>'id')::uuid for update;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end;
    if not found or v_inv.to_key <> v_me_key then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if v_inv.status <> 'pending' then
      return jsonb_build_object('ok', true, 'status', v_inv.status, 'roomCode', v_inv.room_code);
    end if;
    if coalesce(v_inv.room_invite_id, '') <> '' then
      v_res := public.room_apply('invite_respond', jsonb_build_object(
        'playerId', v_me_key, 'code', v_inv.room_code,
        'inviteId', v_inv.room_invite_id, 'accept', v_take));
    end if;
    update public.friend_invites
       set status = case when v_take then 'accepted' else 'declined' end, responded_ms = v_now
     where id = v_inv.id;
    perform public.friend_notify(v_inv.from_key, 'invite_answer',
      jsonb_build_object('roomCode', v_inv.room_code, 'accepted', v_take,
        'from', jsonb_build_object('profileKey', v_me.profile_key, 'name', v_me.name)));
    return jsonb_build_object('ok', true, 'roomCode', v_inv.room_code,
      'status', case when v_take then 'accepted' else 'declined' end);
  end if;

  -- ------------------------------------------------------ ask to join room
  if p_action = 'room_info' then
    if v_room_code = '' then return jsonb_build_object('ok', false, 'error', 'invalid_code'); end if;
    select value into v_room from public.app_state where key = 'challenge_room::' || v_room_code;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    return jsonb_build_object('ok', true, 'room', jsonb_build_object(
      'code', v_room_code, 'status', coalesce(v_room->>'status', ''),
      'hostKey', coalesce(v_room->>'hostId', ''),
      'privacy', coalesce(v_room->'settings'->>'privacy', 'friends'),
      'playerCount', coalesce(jsonb_array_length(coalesce(v_room->'players', '[]'::jsonb)), 0),
      'maxPlayers', coalesce((v_room->>'maxPlayers')::int, 4),
      'subjectTitle', coalesce(v_room->'settings'->>'subjectTitle', '')),
      'isHost', coalesce(v_room->>'hostId', '') = v_me_key,
      'isFriend', public.friend_are_friends(v_me_key, coalesce(v_room->>'hostId', '')),
      'joined', exists (select 1 from jsonb_array_elements(coalesce(v_room->'players', '[]'::jsonb)) p where p->>'id' = v_me_key),
      'request', coalesce((
        select jsonb_build_object('id', j.id, 'status', j.status)
          from public.friend_join_requests j
         where j.room_code = v_room_code and j.from_key = v_me_key and j.status in ('pending', 'approved')
         order by j.created_ms desc limit 1), 'null'::jsonb));
  end if;

  if p_action = 'join_request' then
    if v_room_code = '' then return jsonb_build_object('ok', false, 'error', 'invalid_code'); end if;
    select value into v_room from public.app_state where key = 'challenge_room::' || v_room_code;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    if coalesce(v_room->>'status', '') <> 'LOBBY' then return jsonb_build_object('ok', false, 'error', 'started'); end if;
    if jsonb_array_length(coalesce(v_room->'players', '[]'::jsonb)) >= coalesce((v_room->>'maxPlayers')::int, 4) then
      return jsonb_build_object('ok', false, 'error', 'full');
    end if;
    if exists (select 1 from jsonb_array_elements(coalesce(v_room->'players', '[]'::jsonb)) p where p->>'id' = v_me_key) then
      return jsonb_build_object('ok', false, 'error', 'already_in');
    end if;
    v_privacy := coalesce(v_room->'settings'->>'privacy', 'friends');
    if v_privacy = 'invite' then return jsonb_build_object('ok', false, 'error', 'invite_only'); end if;
    if v_privacy = 'friends' and not public.friend_are_friends(v_me_key, coalesce(v_room->>'hostId', '')) then
      return jsonb_build_object('ok', false, 'error', 'not_friend');
    end if;
    if public.friend_blocked(v_me_key, coalesce(v_room->>'hostId', '')) then
      return jsonb_build_object('ok', false, 'error', 'blocked');
    end if;
    insert into public.friend_join_requests (room_code, from_key, host_key, status, created_ms)
    values (v_room_code, v_me_key, coalesce(v_room->>'hostId', ''),
            case when v_privacy = 'friends' then 'approved' else 'pending' end, v_now);
    perform public.friend_notify(coalesce(v_room->>'hostId', ''), 'join_request',
      jsonb_build_object('roomCode', v_room_code, 'requestId', (
        select id from public.friend_join_requests
         where room_code = v_room_code and from_key = v_me_key order by created_ms desc limit 1),
        'from', jsonb_build_object('profileKey', v_me.profile_key, 'name', v_me.name, 'friendId', v_me.friend_id)));
    return jsonb_build_object('ok', true,
      'status', case when v_privacy = 'friends' then 'approved' else 'pending' end);
  end if;

  if p_action = 'join_request_respond' then
    begin
      select * into v_jr from public.friend_join_requests where id = (p_payload->>'id')::uuid for update;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end;
    if not found or v_jr.host_key <> v_me_key then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if v_jr.status <> 'pending' then
      return jsonb_build_object('ok', true, 'status', v_jr.status);
    end if;
    update public.friend_join_requests
       set status = case when v_take then 'approved' else 'refused' end, responded_ms = v_now
     where id = v_jr.id;
    perform public.friend_notify(v_jr.from_key, 'join_answer',
      jsonb_build_object('roomCode', v_jr.room_code, 'accepted', v_take));
    return jsonb_build_object('ok', true, 'roomCode', v_jr.room_code,
      'status', case when v_take then 'approved' else 'refused' end);
  end if;

  return jsonb_build_object('ok', false, 'error', 'unknown_action');
end;
$$;

grant execute on function public.friends_api(text, jsonb) to anon, authenticated;
grant execute on function public.friends_migrate_legacy() to anon, authenticated;

-- --------------------------------------------------------------- muting ----
-- A muted notification type is not stored at all: muting has to stop the row,
-- not just hide it, or it comes back the moment the client forgets the filter.
create or replace function public.friend_notify(p_user text, p_type text, p_payload jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_prefs jsonb;
begin
  select notify_prefs into v_prefs from public.friend_users where profile_key = p_user;
  if v_prefs is not null and (v_prefs ->> p_type) = 'false' then
    return;
  end if;
  insert into public.friend_notifications (user_key, type, payload, created_ms)
  values (p_user, p_type, coalesce(p_payload, '{}'::jsonb), public.friend_now());
end $$;
