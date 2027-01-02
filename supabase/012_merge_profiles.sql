-- 012: merge two profiles that belong to the same student.
--
-- An edit used to mint a second profile key, so a few students have two rows:
-- one holding their old name/committee, one holding the new one, both pointing
-- at the same student id. This folds one into the other: attempts, results,
-- friends, requests, blocks and invites move to the surviving key with no
-- duplicate rows, and the whole pre-merge state is kept in public.profile_merges
-- so every merge can be inspected and undone.
--
-- Nothing runs on its own: merge_profiles() is called per case.
-- Undo one case: read profile_merges.backup for that row and write the two
-- profiles and the friend rows back.

create table if not exists public.profile_merges (
  id           uuid primary key default gen_random_uuid(),
  merged_at    timestamptz not null default now(),
  student_id   uuid,
  survivor_key text not null,
  merged_key   text not null,
  moved        jsonb not null default '{}'::jsonb,
  backup       jsonb not null default '{}'::jsonb
);
alter table public.profile_merges enable row level security;
revoke all on public.profile_merges from anon, authenticated;

create or replace function public.merge_profiles(p_survivor text, p_merged text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_a jsonb;
  v_b jsonb;
  v_out jsonb;
  v_bk jsonb;
  v_moved jsonb := '{}'::jsonb;
  v_n int := 0;
  v_sid uuid;
begin
  if p_survivor = p_merged then
    return jsonb_build_object('ok', false, 'error', 'same_key');
  end if;
  select value into v_a from app_state where key = 'student_profile::'||p_survivor;
  select value into v_b from app_state where key = 'student_profile::'||p_merged;
  if v_a is null or v_b is null then
    return jsonb_build_object('ok', false, 'error', 'missing_profile',
      'has_survivor', v_a is not null, 'has_merged', v_b is not null);
  end if;

  -- ---------- snapshot everything first ----------
  v_bk := jsonb_build_object(
    'survivor_profile', v_a,
    'merged_profile', v_b,
    'merged_edges', coalesce((select jsonb_agg(to_jsonb(e)) from friend_edges e
                               where e.user_key = p_merged or e.friend_key = p_merged), '[]'::jsonb),
    'merged_requests', coalesce((select jsonb_agg(to_jsonb(r)) from friend_requests r
                                  where r.from_key = p_merged or r.to_key = p_merged), '[]'::jsonb),
    'merged_blocks', coalesce((select jsonb_agg(to_jsonb(b)) from friend_blocks b
                                where b.blocker_key = p_merged or b.blocked_key = p_merged), '[]'::jsonb),
    'merged_invites', coalesce((select jsonb_agg(to_jsonb(i)) from friend_invites i
                                 where i.from_key = p_merged or i.to_key = p_merged), '[]'::jsonb),
    'merged_user', (select to_jsonb(u) from friend_users u where u.profile_key = p_merged),
    'merged_pointers', coalesce((select jsonb_object_agg(key, value) from app_state
                                  where key in ('challenge_player::'||p_merged,
                                                'challenge_inbox::'||p_merged)), '{}'::jsonb)
  );

  -- ---------- profile blob ----------
  v_out := v_a;
  v_out := jsonb_set(v_out, '{attempts}', coalesce((
    select jsonb_agg(x order by coalesce(x->>'createdAt', ''))
    from (select distinct x from jsonb_array_elements(
            coalesce(v_a->'attempts', '[]'::jsonb) || coalesce(v_b->'attempts', '[]'::jsonb)) x) s
  ), '[]'::jsonb));
  v_out := jsonb_set(v_out, '{ipHistory}', coalesce((
    select jsonb_agg(distinct x) from jsonb_array_elements(
      coalesce(v_a->'ipHistory', '[]'::jsonb) || coalesce(v_b->'ipHistory', '[]'::jsonb)) x
  ), '[]'::jsonb));
  v_out := jsonb_set(v_out, '{visits}',
    to_jsonb(coalesce((v_a->>'visits')::int, 0) + coalesce((v_b->>'visits')::int, 0)));
  v_out := jsonb_set(v_out, '{firstSeen}',
    to_jsonb(least(coalesce(v_a->>'firstSeen', ''), coalesce(v_b->>'firstSeen', ''))));
  v_out := jsonb_set(v_out, '{lastSeen}',
    to_jsonb(greatest(coalesce(v_a->>'lastSeen', ''), coalesce(v_b->>'lastSeen', ''))));
  if coalesce(v_out->>'studentId', '') = '' and coalesce(v_b->>'studentId', '') <> '' then
    v_out := jsonb_set(v_out, '{studentId}', v_b->'studentId');
  end if;
  if coalesce(v_out->>'adaptiveMistakes', 'null') = 'null' and v_b ? 'adaptiveMistakes' then
    v_out := jsonb_set(v_out, '{adaptiveMistakes}', v_b->'adaptiveMistakes');
  end if;
  if coalesce(v_out->>'deviceLabel', '') = '' and coalesce(v_b->>'deviceLabel', '') <> '' then
    v_out := jsonb_set(v_out, '{deviceLabel}', v_b->'deviceLabel');
  end if;
  v_sid := nullif(coalesce(v_out->>'studentId', ''), '')::uuid;

  update app_state set value = v_out, updated_at = now()
   where key = 'student_profile::'||p_survivor;
  delete from app_state where key = 'student_profile::'||p_merged;

  -- ---------- friends: one row per pair, nothing doubled ----------
  update friend_edges set friend_key = p_survivor
   where friend_key = p_merged and user_key <> p_survivor
     and not exists (select 1 from friend_edges e
                      where e.user_key = friend_edges.user_key and e.friend_key = p_survivor);
  update friend_edges set user_key = p_survivor
   where user_key = p_merged and friend_key <> p_survivor
     and not exists (select 1 from friend_edges e
                      where e.user_key = p_survivor and e.friend_key = friend_edges.friend_key);
  delete from friend_edges where user_key = p_merged or friend_key = p_merged;
  get diagnostics v_n = row_count;
  v_moved := v_moved || jsonb_build_object('edges_left', v_n);

  update friend_requests set to_key = p_survivor
   where to_key = p_merged and from_key <> p_survivor;
  update friend_requests set from_key = p_survivor
   where from_key = p_merged and to_key <> p_survivor;
  delete from friend_requests where from_key = p_merged or to_key = p_merged;
  v_moved := v_moved || jsonb_build_object('requests_moved', (select count(*) from friend_requests
    where from_key = p_survivor or to_key = p_survivor));

  update friend_blocks set blocked_key = p_survivor
   where blocked_key = p_merged and blocker_key <> p_survivor
     and not exists (select 1 from friend_blocks b
                      where b.blocker_key = friend_blocks.blocker_key and b.blocked_key = p_survivor);
  update friend_blocks set blocker_key = p_survivor
   where blocker_key = p_merged and blocked_key <> p_survivor
     and not exists (select 1 from friend_blocks b
                      where b.blocker_key = p_survivor and b.blocked_key = friend_blocks.blocked_key);
  delete from friend_blocks where blocker_key = p_merged or blocked_key = p_merged;

  update friend_invites set to_key = p_survivor where to_key = p_merged and from_key <> p_survivor;
  update friend_invites set from_key = p_survivor where from_key = p_merged and to_key <> p_survivor;
  delete from friend_invites where from_key = p_merged or to_key = p_merged;

  delete from friend_users where profile_key = p_merged;

  -- one-room pointers move only when the survivor has none of its own
  update app_state set key = replace(key, p_merged, p_survivor), updated_at = now()
   where key in ('challenge_player::'||p_merged, 'challenge_inbox::'||p_merged)
     and not exists (select 1 from app_state a
                      where a.key = replace(app_state.key, p_merged, p_survivor));

  insert into public.profile_merges(student_id, survivor_key, merged_key, moved, backup)
  values (v_sid, p_survivor, p_merged, v_moved, v_bk);

  return jsonb_build_object('ok', true, 'survivor', p_survivor, 'merged', p_merged,
    'student_id', v_sid, 'attempts', jsonb_array_length(v_out->'attempts'), 'moved', v_moved);
end;
$fn$;

revoke all on function public.merge_profiles(text, text) from public;
grant execute on function public.merge_profiles(text, text) to service_role;
