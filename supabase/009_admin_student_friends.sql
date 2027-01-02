-- ============================================================================
-- Admin: one student's friendships, for the private registrations page.
--
-- Same guard as admin_registrations(): the unguessable registrations key from
-- private_config. It returns one student only, so the admin page stays fast
-- with hundreds of students - the profile asks for it when it is opened.
-- Reads the real friends tables (friend_edges / friend_requests /
-- friend_blocks), never the old arrays.
-- ============================================================================

create or replace function public.admin_student_friends(p_key text, p_profile_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key  text;
  v_user public.friend_users;
begin
  select value into v_key from public.private_config where key = 'registrations_key';
  if v_key is null or p_key is null or p_key <> v_key then
    perform pg_sleep(1);
    raise exception 'unauthorized';
  end if;

  if coalesce(p_profile_key, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'no_profile');
  end if;

  select * into v_user from public.friend_users where profile_key = p_profile_key;

  return jsonb_build_object(
    'ok', true,
    'user', case when v_user.profile_key is null then null else jsonb_build_object(
        'profileKey', v_user.profile_key,
        'friendId', v_user.friend_id,
        'name', v_user.name,
        'presence', public.friend_state_of(v_user.last_seen_ms, v_user.presence_state, v_user.presence_visible),
        'presenceVisible', v_user.presence_visible) end,
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
        'profileKey', u.profile_key, 'name', u.name, 'friendId', u.friend_id,
        'committee', u.committee, 'sinceMs', e.created_ms, 'favorite', e.favorite) order by u.name)
        from public.friend_edges e
        join public.friend_users u on u.profile_key = e.friend_key
       where e.user_key = p_profile_key), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'profileKey', u.profile_key, 'name', u.name,
        'friendId', u.friend_id, 'createdMs', r.created_ms) order by r.created_ms desc)
        from public.friend_requests r
        join public.friend_users u on u.profile_key = r.from_key
       where r.to_key = p_profile_key and r.status = 'pending'), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'profileKey', u.profile_key, 'name', u.name,
        'friendId', u.friend_id, 'createdMs', r.created_ms) order by r.created_ms desc)
        from public.friend_requests r
        join public.friend_users u on u.profile_key = r.to_key
       where r.from_key = p_profile_key and r.status = 'pending'), '[]'::jsonb),
    'blocked', coalesce((
      select jsonb_agg(jsonb_build_object(
        'profileKey', u.profile_key, 'name', u.name, 'friendId', u.friend_id) order by u.name)
        from public.friend_blocks b
        join public.friend_users u on u.profile_key = b.blocked_key
       where b.blocker_key = p_profile_key), '[]'::jsonb),
    'blockedBy', coalesce((
      select jsonb_agg(jsonb_build_object(
        'profileKey', u.profile_key, 'name', u.name, 'friendId', u.friend_id) order by u.name)
        from public.friend_blocks b
        join public.friend_users u on u.profile_key = b.blocker_key
       where b.blocked_key = p_profile_key), '[]'::jsonb)
  );
end $$;

revoke all on function public.admin_student_friends(text, text) from public;
grant execute on function public.admin_student_friends(text, text) to anon;
