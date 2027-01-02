import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StudentIdentity } from '../services/registrationService';
import {
  FriendCardRow,
  FriendIdentity,
  FriendInviteRow,
  FriendListPayload,
  FriendNotification,
  FriendRequestRow,
  FriendUser,
  PresenceState,
  friendsApi,
  identityOf,
} from '../services/friendsApi';

export interface FriendCounts {
  friends: number;
  incoming: number;
  outgoing: number;
  unread: number;
  invites: number;
}

const EMPTY: FriendListPayload = { ok: true, friends: [], incoming: [], outgoing: [], invites: [] };

/**
 * One place that keeps the friends page, the nav badge and the lobby invite
 * window on the same server state. Polling is deliberate: the server row is the
 * truth, and a poll every few seconds is enough for "live" without pretending a
 * socket is the source of data.
 */
export function useFriends(identity: StudentIdentity | null, presence?: { state: PresenceState; room?: string }) {
  const me: FriendIdentity | null = useMemo(() => identityOf(identity), [identity?.name, identity?.committee]);
  const [list, setList] = useState<FriendListPayload>(EMPTY);
  const [profile, setProfile] = useState<FriendUser | null>(null);
  const [counts, setCounts] = useState<FriendCounts>({ friends: 0, incoming: 0, outgoing: 0, unread: 0, invites: 0 });
  const [notifications, setNotifications] = useState<FriendNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const alive = useRef(true);

  const inFlight = useRef(false);
  const refresh = useCallback(async () => {
    if (!me || inFlight.current) return;
    inFlight.current = true;
    try {
      const [listRes, meRes] = await Promise.all([
        friendsApi.list(me),
        friendsApi.me(me, presence?.state, presence?.room),
      ]);
      if (!alive.current) return;
      if (listRes) {
        setList(listRes);
        setOffline(false);
      } else {
        setOffline(true);
      }
      if (meRes?.user) setProfile(meRes.user);
      if (meRes?.counts) {
        setCounts({
          friends: meRes.counts.friends || 0,
          incoming: meRes.counts.incoming || 0,
          outgoing: meRes.counts.outgoing || 0,
          unread: meRes.counts.unread || 0,
          invites: meRes.counts.invites || 0,
        });
      }
      setLoading(false);
    } finally {
      inFlight.current = false;
    }
  }, [me?.profileKey, presence?.state, presence?.room]);

  const refreshNotifications = useCallback(async () => {
    if (!me) return;
    const res = await friendsApi.notifications(me);
    if (!alive.current || !res) return;
    setNotifications(res.items || []);
    setCounts((prev) => ({ ...prev, unread: res.unread }));
  }, [me?.profileKey]);

  useEffect(() => {
    alive.current = true;
    if (!me) {
      setLoading(false);
      return () => {
        alive.current = false;
      };
    }
    void refresh();
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void refresh();
    }, 8000);
    return () => {
      alive.current = false;
      window.clearInterval(timer);
    };
  }, [me?.profileKey, presence?.state, presence?.room]);

  const incoming: FriendRequestRow[] = list.incoming || [];
  const outgoing: FriendRequestRow[] = list.outgoing || [];
  const friends: FriendCardRow[] = list.friends || [];
  const invites: FriendInviteRow[] = list.invites || [];

  const actions = useMemo(
    () => ({
      async search(q: string) {
        if (!me) return [];
        const res = await friendsApi.search(me, q);
        return res?.results || [];
      },
      async addFriend(profileKey: string) {
        if (!me) return 'error';
        const res = await friendsApi.request(me, profileKey);
        await refresh();
        return res?.status || res?.error || 'error';
      },
      async accept(id: string) {
        if (!me) return;
        await friendsApi.respond(me, id, true);
        await refresh();
      },
      async decline(id: string) {
        if (!me) return;
        await friendsApi.respond(me, id, false);
        await refresh();
      },
      async cancel(id: string) {
        if (!me) return;
        await friendsApi.cancel(me, id);
        await refresh();
      },
      async remove(profileKey: string) {
        if (!me) return;
        await friendsApi.remove(me, profileKey);
        await refresh();
      },
      async favorite(profileKey: string, value: boolean) {
        if (!me) return;
        await friendsApi.favorite(me, profileKey, value);
        await refresh();
      },
      async mute(profileKey: string, value: boolean) {
        if (!me) return;
        await friendsApi.mute(me, profileKey, value);
        await refresh();
      },
      async block(profileKey: string) {
        if (!me) return;
        await friendsApi.block(me, profileKey);
        await refresh();
      },
      async unblock(profileKey: string) {
        if (!me) return;
        await friendsApi.unblock(me, profileKey);
        await refresh();
      },
      async privacy(patch: { allowRequests?: string; allowInvites?: string; presenceVisible?: boolean; notifyPrefs?: Record<string, boolean> }) {
        if (!me) return;
        await friendsApi.privacy(me, patch);
        await refresh();
      },
      async h2h(profileKey: string) {
        if (!me) return null;
        return friendsApi.h2h(me, profileKey);
      },
      async recent() {
        if (!me) return [];
        const res = await friendsApi.recent(me);
        return res?.players || [];
      },
      async leaderboard(period: 'week' | 'month' | 'all') {
        if (!me) return [];
        const res = await friendsApi.leaderboard(me, period);
        return res?.rows || [];
      },
      async inviteToRoom(roomCode: string, session: string, targets: { id: string; name: string; committee: string }[]) {
        if (!me) return { ok: false, sent: 0 };
        const res = await friendsApi.invite(me, roomCode, session, targets);
        await refresh();
        return { ok: !!res?.ok, sent: res?.sent || 0, error: res?.error };
      },
      async respondInvite(id: string, accept: boolean) {
        if (!me) return null;
        const res = await friendsApi.inviteRespond(me, id, accept);
        await refresh();
        return res;
      },
      async roomInfo(roomCode: string) {
        if (!me) return null;
        return friendsApi.roomInfo(me, roomCode);
      },
      async askToJoin(roomCode: string) {
        if (!me) return null;
        const res = await friendsApi.joinRequest(me, roomCode);
        await refresh();
        return res;
      },
      async answerJoin(id: string, accept: boolean) {
        if (!me) return null;
        const res = await friendsApi.joinRequestRespond(me, id, accept);
        await refresh();
        return res;
      },
      async markRead(id?: string) {
        if (!me) return;
        await friendsApi.notifRead(me, id);
        await refreshNotifications();
        await refresh();
      },
      refresh,
      refreshNotifications,
    }),
    [me?.profileKey, refresh, refreshNotifications]
  );

  return { me, profile, friends, incoming, outgoing, invites, counts, notifications, loading, offline, ...actions };
}

/** The small counter the nav needs, without mounting the whole page. */
export function useFriendsBadge(identity: StudentIdentity | null): {
  incoming: number;
  unread: number;
  invites: number;
  friendId: string;
} {
  const me = useMemo(() => identityOf(identity), [identity?.name, identity?.committee]);
  const [state, setState] = useState({ incoming: 0, unread: 0, invites: 0, friendId: '' });
  useEffect(() => {
    if (!me) return;
    let alive = true;
    const tick = async () => {
      const res = await friendsApi.me(me);
      if (!alive || !res) return;
      setState({
        incoming: res.counts?.incoming || 0,
        unread: res.counts?.unread || 0,
        invites: res.counts?.invites || 0,
        friendId: res.user?.friendId || '',
      });
    };
    void tick();
    // Requests arrive from other phones, so the badge refreshes on its own even
    // when the page is left open.
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void tick();
    }, 15000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [me?.profileKey]);
  return state;
}
