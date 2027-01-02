import { supabase, supabaseEnabled } from './supabaseService';
import { buildProfileKey } from './profileService';
import { StudentIdentity } from './registrationService';

/**
 * The friends system lives on the server: identities, friendships, requests,
 * blocks, invites, presence, notifications, head-to-head and the friends
 * leaderboard are all read and written through one Postgres function
 * (public.friends_api, see supabase/006_friends.sql). The browser never writes
 * a friendship row itself, so both sides of a friendship can never disagree.
 *
 * Everything here is a thin wrapper: it fills in who is asking and returns the
 * server's answer. A local mirror is kept only so the page paints instantly and
 * survives a flaky connection.
 */

export interface FriendIdentity {
  name: string;
  committee: string;
  profileKey: string;
}

export type PresenceState = 'online' | 'lobby' | 'playing' | 'exam' | 'idle' | 'offline' | 'hidden';

export interface FriendUser {
  profileKey: string;
  friendId: string;
  name: string;
  committee: string;
  avatar: string;
  presence?: PresenceState;
  presenceVisible?: boolean;
  allowRequests?: 'everyone' | 'nobody';
  allowInvites?: 'everyone' | 'nobody';
  notifyPrefs?: Record<string, boolean>;
}

export interface FriendCardRow extends FriendUser {
  presence: PresenceState;
  room: string;
  favorite: boolean;
  muted: boolean;
  lastSeenMs: number;
}

export interface FriendRequestRow extends FriendUser {
  id: string;
  createdMs: number;
  presence: PresenceState;
}

export interface FriendInviteRow {
  id: string;
  roomCode: string;
  createdMs: number;
  status: string;
  profileKey: string;
  name: string;
  friendId: string;
  subjectTitle: string;
  playerCount: number;
  maxPlayers: number;
}

export interface FriendListPayload {
  ok: boolean;
  friends: FriendCardRow[];
  incoming: FriendRequestRow[];
  outgoing: FriendRequestRow[];
  invites: FriendInviteRow[];
}

export interface FriendSearchRow extends FriendUser {
  presence: PresenceState;
  relation: 'friend' | 'requested' | 'incoming' | 'none';
}

export interface HeadToHead {
  other: { profileKey: string; name: string; friendId: string; avatar: string };
  stats: {
    matches: number;
    wins: number;
    losses: number;
    draws: number;
    winRate: number;
    bestStreak: number;
    last: { code: string; finishedMs: number; myScore: number; theirScore: number; result: 'win' | 'loss' | 'draw' }[];
  };
}

export interface LeaderboardRow extends FriendUser {
  isMe: boolean;
  presence: PresenceState;
  matches: number;
  wins: number;
  points: number;
}

export interface RecentPlayer {
  profileKey: string;
  name: string;
  friendId: string;
  avatar: string;
  lastMs: number;
  matches: number;
  lastResult: 'win' | 'loss' | 'draw' | null;
  isFriend: boolean;
  presence: PresenceState;
}

export interface FriendNotification {
  id: string;
  type: string;
  payload: Record<string, any>;
  createdMs: number;
  read: boolean;
}

export function identityOf(identity: StudentIdentity | null | undefined): FriendIdentity | null {
  if (!identity || !identity.name || !identity.committee) return null;
  return {
    name: identity.name,
    committee: identity.committee,
    profileKey: buildProfileKey(identity.name, identity.committee),
  };
}

/** Same rule as the room engine: give up rather than leave the page waiting. */
const FRIENDS_TIMEOUT_MS = 9000;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

async function call<T>(action: string, payload: Record<string, unknown>): Promise<T | null> {
  if (!supabaseEnabled || !supabase) return null;
  try {
    const { data, error } = await withTimeout(
      Promise.resolve(
        supabase.rpc('friends_api', {
          p_action: action,
          p_payload: payload,
        }) as unknown as Promise<{ data: unknown; error: { message?: string } | null }>
      ),
      FRIENDS_TIMEOUT_MS
    );
    if (error) {
      if (typeof console !== 'undefined') console.warn('[friends]', action, error.message);
      return null;
    }
    return (data as T) ?? null;
  } catch {
    return null;
  }
}

const base = (me: FriendIdentity) => ({ me: me.profileKey, name: me.name, committee: me.committee });

export const friendsApi = {
  /** Registers the caller and returns their profile plus the counters. */
  me(me: FriendIdentity, state?: PresenceState, room?: string) {
    return call<{ ok: boolean; user: FriendUser; counts: { friends: number; incoming: number; outgoing: number; unread: number; invites: number } }>(
      'me',
      { ...base(me), state: state ?? '', room: room ?? '' }
    );
  },

  list(me: FriendIdentity) {
    return call<FriendListPayload>('list', base(me));
  },

  search(me: FriendIdentity, q: string) {
    return call<{ ok: boolean; results: FriendSearchRow[] }>('search', { ...base(me), q });
  },

  request(me: FriendIdentity, other: string) {
    return call<{ ok: boolean; status: string; error?: string }>('request', { ...base(me), other });
  },

  respond(me: FriendIdentity, id: string, accept: boolean) {
    return call<{ ok: boolean; status: string }>('respond', { ...base(me), id, accept });
  },

  cancel(me: FriendIdentity, id: string) {
    return call<{ ok: boolean }>('cancel', { ...base(me), id });
  },

  remove(me: FriendIdentity, other: string) {
    return call<{ ok: boolean }>('remove', { ...base(me), other });
  },

  favorite(me: FriendIdentity, other: string, value: boolean) {
    return call<{ ok: boolean }>('favorite', { ...base(me), other, accept: value });
  },

  mute(me: FriendIdentity, other: string, value: boolean) {
    return call<{ ok: boolean }>('mute', { ...base(me), other, accept: value });
  },

  block(me: FriendIdentity, other: string) {
    return call<{ ok: boolean }>('block', { ...base(me), other });
  },

  unblock(me: FriendIdentity, other: string) {
    return call<{ ok: boolean }>('unblock', { ...base(me), other });
  },

  blocked(me: FriendIdentity) {
    return call<{ ok: boolean; blocked: FriendUser[] }>('blocked', base(me));
  },

  privacy(
    me: FriendIdentity,
    patch: { allowRequests?: string; allowInvites?: string; presenceVisible?: boolean; notifyPrefs?: Record<string, boolean> }
  ) {
    return call<{ ok: boolean }>('privacy', { ...base(me), ...patch });
  },

  presence(me: FriendIdentity, state: PresenceState, room: string) {
    return call<{ ok: boolean }>('presence', { ...base(me), state, room });
  },

  recent(me: FriendIdentity) {
    return call<{ ok: boolean; players: RecentPlayer[] }>('recent', base(me));
  },

  h2h(me: FriendIdentity, other: string) {
    return call<HeadToHead>('h2h', { ...base(me), other });
  },

  leaderboard(me: FriendIdentity, period: 'week' | 'month' | 'all') {
    return call<{ ok: boolean; rows: LeaderboardRow[]; period: string }>('leaderboard', { ...base(me), period });
  },

  notifications(me: FriendIdentity) {
    return call<{ ok: boolean; items: FriendNotification[]; unread: number }>('notifications', base(me));
  },

  notifRead(me: FriendIdentity, id?: string) {
    return call<{ ok: boolean }>('notif_read', { ...base(me), id: id ?? '' });
  },

  /** Invites friends into a room the caller is already seated in. */
  invite(me: FriendIdentity, roomCode: string, session: string, targets: { id: string; name: string; committee: string }[]) {
    return call<{ ok: boolean; roomCode: string; sent: number; error?: string }>('invite', {
      ...base(me),
      roomCode,
      session,
      targets,
    });
  },

  inviteRespond(me: FriendIdentity, id: string, accept: boolean) {
    return call<{ ok: boolean; roomCode: string; status: string }>('invite_respond', { ...base(me), id, accept });
  },

  roomInfo(me: FriendIdentity, roomCode: string) {
    return call<{
      ok: boolean;
      room: { code: string; status: string; hostKey: string; privacy: string; playerCount: number; maxPlayers: number; subjectTitle: string };
      isHost: boolean;
      isFriend: boolean;
      joined: boolean;
      request: { id: string; status: string } | null;
    }>('room_info', { ...base(me), roomCode });
  },

  joinRequest(me: FriendIdentity, roomCode: string) {
    return call<{ ok: boolean; status?: string; error?: string }>('join_request', { ...base(me), roomCode });
  },

  joinRequestRespond(me: FriendIdentity, id: string, accept: boolean) {
    return call<{ ok: boolean; roomCode: string; status: string }>('join_request_respond', { ...base(me), id, accept });
  },
};

/** The friend link that opens the app straight on the add-friend screen. */
export function friendLink(profileKey: string, friendId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://the-exam-six.vercel.app';
  return `${origin}/?friend=${encodeURIComponent(friendId)}&k=${encodeURIComponent(profileKey)}`;
}

export function presenceLabel(state: PresenceState): { emoji: string; text: string } {
  switch (state) {
    case 'lobby':
      return { emoji: '🟡', text: 'داخل غرفة انتظار' };
    case 'playing':
      return { emoji: '🎮', text: 'يلعب تحديًا الآن' };
    case 'exam':
      return { emoji: '📚', text: 'بيحل امتحان' };
    case 'idle':
      return { emoji: '🌙', text: 'غير نشط' };
    case 'hidden':
      return { emoji: '⚪', text: 'غير متصل' };
    case 'online':
      return { emoji: '🟢', text: 'متصل الآن' };
    default:
      return { emoji: '⚪', text: 'غير متصل' };
  }
}
