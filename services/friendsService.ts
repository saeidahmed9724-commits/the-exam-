import { supabase, supabaseEnabled, loadAppState, saveAppState } from './supabaseService';
import { buildProfileKey } from './profileService';

/**
 * Real friendships: the list lives on the server, so a friend accepted on the
 * phone is there on the laptop too.
 *
 * Both sides are written when a request is accepted, and removing a friend
 * deletes the entry from both lists. A local mirror is kept only as a cache so
 * the list paints instantly (and survives a flaky connection).
 *
 * Storage note: the public (anon) key may only write a few key prefixes, and
 * `challenge_invite::` is one of them (see supabase/001_lockdown_app_state.sql).
 * Friend rows ride that prefix so no DB migration / admin session is needed.
 */
export interface FriendEntry {
  name: string;
  committee: string;
  profileKey: string;
  addedAt: number;
}

export interface FriendRequest {
  id: string;
  fromName: string;
  fromCommittee: string;
  fromProfileKey: string;
  createdAt: string;
}

const FRIENDS_PREFIX = 'challenge_invite::friends::';
const REQUESTS_PREFIX = 'challenge_invite::freq::';
const CACHE_KEY = (profileKey: string) => `exam_friends_cache_v2::${profileKey}`;
const REQUESTS_CACHE_KEY = (profileKey: string) => `exam_friend_requests_cache_v2::${profileKey}`;

function readCache<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCache(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

function cleanName(name: string): string {
  return (name || '').trim().replace(/\s+/g, ' ');
}

/** The friend list for this student: server first, local cache as a fallback. */
export async function fetchFriends(profileKey: string): Promise<FriendEntry[]> {
  const cached = readCache<FriendEntry>(CACHE_KEY(profileKey));
  if (!supabaseEnabled) return cached;
  const remote = await loadAppState<FriendEntry[]>(`${FRIENDS_PREFIX}${profileKey}`);
  if (Array.isArray(remote)) {
    const list = remote.filter((f) => f && f.profileKey);
    writeCache(CACHE_KEY(profileKey), list);
    return list;
  }
  return cached;
}

/** Pending friend requests sent to this student. */
export async function fetchIncomingRequests(profileKey: string): Promise<FriendRequest[]> {
  const cached = readCache<FriendRequest>(REQUESTS_CACHE_KEY(profileKey));
  if (!supabaseEnabled) return cached;
  const remote = await loadAppState<FriendRequest[]>(`${REQUESTS_PREFIX}${profileKey}`);
  if (Array.isArray(remote)) {
    const list = remote.filter((r) => r && r.fromProfileKey);
    writeCache(REQUESTS_CACHE_KEY(profileKey), list);
    return list;
  }
  return cached;
}

async function saveFriendList(profileKey: string, list: FriendEntry[]): Promise<void> {
  writeCache(CACHE_KEY(profileKey), list);
  await saveAppState(`${FRIENDS_PREFIX}${profileKey}`, list);
}

async function saveRequests(profileKey: string, list: FriendRequest[]): Promise<void> {
  writeCache(REQUESTS_CACHE_KEY(profileKey), list);
  await saveAppState(`${REQUESTS_PREFIX}${profileKey}`, list);
}

async function serverFriends(profileKey: string): Promise<FriendEntry[]> {
  if (!supabaseEnabled) return readCache<FriendEntry>(CACHE_KEY(profileKey));
  const remote = await loadAppState<FriendEntry[]>(`${FRIENDS_PREFIX}${profileKey}`);
  return Array.isArray(remote) ? remote.filter((f) => f && f.profileKey) : [];
}

async function serverRequests(profileKey: string): Promise<FriendRequest[]> {
  if (!supabaseEnabled) return readCache<FriendRequest>(REQUESTS_CACHE_KEY(profileKey));
  const remote = await loadAppState<FriendRequest[]>(`${REQUESTS_PREFIX}${profileKey}`);
  return Array.isArray(remote) ? remote.filter((r) => r && r.fromProfileKey) : [];
}

export interface FriendIdentity {
  name: string;
  committee: string;
  profileKey: string;
}

/** Ask another student to be friends. Their list only changes when they accept. */
export async function sendFriendRequest(
  me: FriendIdentity,
  targetName: string,
  targetCommittee: string
): Promise<'sent' | 'already_friends' | 'already_asked' | 'self' | 'error'> {
  const name = cleanName(targetName);
  const committee = (targetCommittee || '').trim();
  const targetKey = buildProfileKey(name, committee);
  if (!targetKey || !name || !committee) return 'error';
  if (targetKey === me.profileKey) return 'self';

  const myFriends = await serverFriends(me.profileKey);
  if (myFriends.some((f) => f.profileKey === targetKey)) return 'already_friends';

  const theirRequests = await serverRequests(targetKey);
  if (theirRequests.some((r) => r.fromProfileKey === me.profileKey)) return 'already_asked';

  const request: FriendRequest = {
    id: `freq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    fromName: cleanName(me.name),
    fromCommittee: (me.committee || '').trim(),
    fromProfileKey: me.profileKey,
    createdAt: new Date().toISOString(),
  };
  await saveRequests(targetKey, [request, ...theirRequests].slice(0, 40));
  return 'sent';
}

/** Accept a request: both lists get the other student, and the request goes away. */
export async function acceptFriendRequest(
  me: FriendIdentity,
  request: FriendRequest
): Promise<FriendEntry[]> {
  const now = Date.now();
  const myList = await serverFriends(me.profileKey);
  if (!myList.some((f) => f.profileKey === request.fromProfileKey)) {
    myList.push({
      name: request.fromName,
      committee: request.fromCommittee,
      profileKey: request.fromProfileKey,
      addedAt: now,
    });
  }
  await saveFriendList(me.profileKey, myList);

  const theirList = await serverFriends(request.fromProfileKey);
  if (!theirList.some((f) => f.profileKey === me.profileKey)) {
    theirList.push({
      name: cleanName(me.name),
      committee: (me.committee || '').trim(),
      profileKey: me.profileKey,
      addedAt: now,
    });
  }
  await saveFriendList(request.fromProfileKey, theirList);

  const remaining = (await serverRequests(me.profileKey)).filter((r) => r.id !== request.id);
  await saveRequests(me.profileKey, remaining);

  // A crossing request from me to them is now redundant.
  const theirPending = (await serverRequests(request.fromProfileKey)).filter(
    (r) => r.fromProfileKey !== me.profileKey
  );
  await saveRequests(request.fromProfileKey, theirPending);

  return myList;
}

export async function declineFriendRequest(
  profileKey: string,
  requestId: string
): Promise<FriendRequest[]> {
  const remaining = (await serverRequests(profileKey)).filter((r) => r.id !== requestId);
  await saveRequests(profileKey, remaining);
  return remaining;
}

/** Remove a friend from both lists (and clear any pending requests either way). */
export async function removeFriend(
  me: FriendIdentity,
  friendKey: string
): Promise<FriendEntry[]> {
  const myList = (await serverFriends(me.profileKey)).filter((f) => f.profileKey !== friendKey);
  await saveFriendList(me.profileKey, myList);

  const theirList = (await serverFriends(friendKey)).filter((f) => f.profileKey !== me.profileKey);
  await saveFriendList(friendKey, theirList);

  const myRequests = (await serverRequests(me.profileKey)).filter(
    (r) => r.fromProfileKey !== friendKey
  );
  await saveRequests(me.profileKey, myRequests);

  const theirRequests = (await serverRequests(friendKey)).filter(
    (r) => r.fromProfileKey !== me.profileKey
  );
  await saveRequests(friendKey, theirRequests);

  return myList;
}

/** Announces this player and reports which profile keys are online. */
export function subscribeToPresence(params: {
  profileKey: string;
  name: string;
  onOnlineChange: (onlineKeys: string[]) => void;
}): () => void {
  if (!supabaseEnabled || !supabase) {
    params.onOnlineChange([]);
    return () => {};
  }
  const channel = supabase.channel('challenge_presence', {
    config: { presence: { key: params.profileKey } },
  });
  const read = () => {
    const state = channel.presenceState() as Record<string, unknown[]>;
    params.onOnlineChange(Object.keys(state));
  };
  channel.on('presence', { event: 'sync' }, read);
  channel.on('presence', { event: 'join' }, read);
  channel.on('presence', { event: 'leave' }, read);
  void channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      void channel.track({ name: params.name, at: Date.now() });
    }
  });
  return () => {
    void supabase?.removeChannel(channel);
  };
}
