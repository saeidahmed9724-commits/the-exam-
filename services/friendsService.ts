import { supabase, supabaseEnabled } from './supabaseService';
import { buildProfileKey } from './profileService';

/**
 * Friends and who is online right now.
 *
 * The list lives on the device (per student) — no extra table, no paid
 * dependency. Presence rides the Realtime socket the challenge already uses, so
 * a friend shows 🟢 only while they actually have the site open.
 */
export interface FriendEntry {
  name: string;
  committee: string;
  profileKey: string;
  addedAt: number;
}

const KEY = (profileKey: string) => `exam_friends_v1::${profileKey}`;

export function loadFriends(profileKey: string): FriendEntry[] {
  try {
    const raw = localStorage.getItem(KEY(profileKey));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((f) => f && f.profileKey) : [];
  } catch {
    return [];
  }
}

export function saveFriends(profileKey: string, list: FriendEntry[]): void {
  try {
    localStorage.setItem(KEY(profileKey), JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export function addFriend(profileKey: string, name: string, committee: string): FriendEntry[] {
  const key = buildProfileKey(name, committee);
  const list = loadFriends(profileKey);
  if (!key || list.some((f) => f.profileKey === key)) return list;
  const next = [...list, { name: name.trim(), committee: committee.trim(), profileKey: key, addedAt: Date.now() }];
  saveFriends(profileKey, next);
  return next;
}

export function removeFriend(profileKey: string, friendKey: string): FriendEntry[] {
  const next = loadFriends(profileKey).filter((f) => f.profileKey !== friendKey);
  saveFriends(profileKey, next);
  return next;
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
