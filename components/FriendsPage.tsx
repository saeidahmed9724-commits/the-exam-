import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Grade, Question, Subject } from '../types';
import { StudentIdentity } from '../services/registrationService';
import { challengePlayerId, createChallengeRoom } from '../services/challengeService';
import { loadSeat, roomApi } from '../services/roomApi';
import { getSubjectsForGrade } from '../services/siteSettings';
import {
  FriendCardRow,
  FriendNotification,
  FriendSearchRow,
  LeaderboardRow,
  RecentPlayer,
  friendLink,
  presenceLabel,
} from '../services/friendsApi';
import { useFriends } from '../hooks/useFriends';
import InboxSheet from './InboxSheet';

interface FriendsPageProps {
  identity: StudentIdentity;
  allQuestions: Record<Grade, Question[]>;
  siteSettings: any;
  currentRoomCode?: string | null;
  initialFriendQuery?: string | null;
  onEnterRoom: (code: string) => void;
  onExit: () => void;
}

type Tab = 'friends' | 'requests' | 'recent' | 'leaderboard';

const AVATAR_TONES = ['#D90D0D', '#8A0A0A', '#B31414', '#7A1010', '#A81818'];

function avatarTone(key: string): string {
  let sum = 0;
  for (let i = 0; i < key.length; i++) sum = (sum + key.charCodeAt(i)) % 97;
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

function initials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

function timeAgo(ms: number): string {
  if (!ms) return 'من غير وقت';
  const diff = Date.now() - ms;
  if (diff < 60000) return 'دلوقتي';
  if (diff < 3600000) return `من ${Math.round(diff / 60000)} دقيقة`;
  if (diff < 86400000) return `من ${Math.round(diff / 3600000)} ساعة`;
  return `من ${Math.round(diff / 86400000)} يوم`;
}

const Avatar: React.FC<{ name: string; keyId: string; size?: number }> = ({ name, keyId, size = 44 }) => (
  <span
    className="rounded-2xl flex items-center justify-center font-black text-white shrink-0"
    style={{ width: size, height: size, background: avatarTone(keyId), fontSize: size * 0.36 }}
  >
    {initials(name)}
  </span>
);

const PresencePill: React.FC<{ state: string }> = ({ state }) => {
  const label = presenceLabel(state as any);
  return (
    <span className="text-[11px] font-bold text-[#E8D6D6]/75">
      {label.emoji} {label.text}
    </span>
  );
};

export default function FriendsPage({
  identity,
  allQuestions,
  siteSettings,
  currentRoomCode,
  initialFriendQuery,
  onEnterRoom,
  onExit,
}: FriendsPageProps) {
  const friends = useFriends(identity, { state: currentRoomCode ? 'lobby' : 'online', room: currentRoomCode || '' });
  const [tab, setTab] = useState<Tab>('friends');
  const [addOpen, setAddOpen] = useState(false);
  const [prefillQuery, setPrefillQuery] = useState<string>('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [profileKey, setProfileKey] = useState<string | null>(null);
  const [quickFor, setQuickFor] = useState<FriendCardRow[] | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  // The room this player is already seated in, so a friend can be invited into
  // it instead of opening a second room.
  const [roomCode, setRoomCode] = useState<string | null>(currentRoomCode || null);
  useEffect(() => {
    if (currentRoomCode) {
      setRoomCode(currentRoomCode);
      return;
    }
    let alive = true;
    void roomApi({ action: 'my_room', playerId: challengePlayerId(identity) }).then((res: any) => {
      // Only reuse a room this browser still holds a seat in; a stale pointer
      // would send invites to a room the player cannot act in.
      if (alive && res?.code && loadSeat(String(res.code))?.session) setRoomCode(String(res.code));
    });
    return () => {
      alive = false;
    };
  }, [currentRoomCode, identity.name, identity.committee]);

  useEffect(() => {
    if (!initialFriendQuery) return;
    setAddOpen(true);
    setPrefillQuery(initialFriendQuery);
  }, [initialFriendQuery]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Sitting on this page while a room is waiting must not cost the player their
  // seat: the room engine hands the host over, or closes the room, when a seat
  // goes quiet for a minute. So this page keeps that seat alive too.
  useEffect(() => {
    if (!roomCode) return;
    let beating = false;
    const beat = () => {
      if (beating) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const seat = loadSeat(roomCode);
      if (!seat?.session) return;
      beating = true;
      void roomApi({ action: 'heartbeat', code: roomCode, playerId: challengePlayerId(identity), session: seat.session })
        .catch(() => undefined)
        .finally(() => {
          beating = false;
        });
    };
    beat();
    const timer = window.setInterval(beat, 15000);
    return () => window.clearInterval(timer);
  }, [roomCode, identity.name, identity.committee]);

  const friendsList = friends.friends;
  const incoming = friends.incoming;
  const outgoing = friends.outgoing;

  // On a phone the request list is the reason people open this page, so it is
  // the first thing shown when something is waiting.
  const [autoSwitched, setAutoSwitched] = useState(false);
  useEffect(() => {
    if (autoSwitched || incoming.length === 0) return;
    setTab('requests');
    setAutoSwitched(true);
  }, [incoming.length, autoSwitched]);

  const activeProfile = useMemo(
    () => friendsList.find((f) => f.profileKey === profileKey) || null,
    [friendsList, profileKey]
  );

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-4 py-2 px-1 sm:px-2 pb-safe text-right">
      <div className="red-glass-panel holo-border rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center text-xl font-black shadow-[0_0_20px_rgba(255,75,75,0.4)]">
              👥
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white">الأصدقاء</h2>
              <p className="text-[11px] font-bold text-[#E8D6D6]/70">
                {friends.profile?.friendId ? `معرفك: ${friends.profile.friendId}` : 'بيتجهّز…'}
                {friendsList.length > 0 ? ` • ${friendsList.length} صديق` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="touch-press px-4 py-2.5 rounded-xl bg-[#D90D0D] hover:bg-[#FF4B4B] text-white text-xs font-black cursor-pointer"
            >
              ➕ إضافة صديق
            </button>
            <button
              type="button"
              onClick={() => {
                setNotifOpen(true);
              }}
              className="touch-press relative px-3 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-xs font-black cursor-pointer"
            >
              🔔
              {friends.counts.unread > 0 && (
                <span className="absolute -top-1.5 -left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D90D0D] text-white text-[10px] font-black flex items-center justify-center">
                  {friends.counts.unread}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="touch-press px-3 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-xs font-black cursor-pointer"
            >
              ⚙️
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {([
            ['friends', `أصدقائي (${friendsList.length})`],
            ['requests', `الطلبات${incoming.length ? ` (${incoming.length})` : ''}`],
            ['recent', 'لعبت معاهم'],
            ['leaderboard', 'الترتيب'],
          ] as [Tab, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer ${
                tab === key ? 'bg-[#F4F0F0] text-[#8A0A0A]' : 'bg-[#0D0102]/70 border border-[#FF4B4B]/25 text-[#E8D6D6]/80'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPickOpen(true)}
            disabled={friendsList.length === 0}
            className="px-3.5 py-2 rounded-xl text-xs font-black bg-[#0D0102]/70 border border-[#FF4B4B]/40 text-[#FFB3B3] cursor-pointer disabled:opacity-40"
          >
            ⚔️ تحدى أصحابك
          </button>
        </div>
      </div>

      {friends.offline && (
        <div className="px-4 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-[11px] font-bold text-[#FFD6D6]">
          مش قادر أوصل للسيرفر دلوقتي — بعرض آخر حاجة محفوظة.
        </div>
      )}

      {tab === 'friends' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {friends.loading && <div className="text-xs font-bold text-[#E8D6D6]/60 p-4">بيحمّل الأصدقاء…</div>}
          {!friends.loading && friendsList.length === 0 && (
            <div className="sm:col-span-2 red-glass-panel holo-border rounded-2xl p-6 text-center space-y-2">
              <p className="text-sm font-black text-white">لسه مفيش أصحاب</p>
              <p className="text-xs font-bold text-[#E8D6D6]/70">
                ابحث بالاسم أو بمعرف المستخدم، أو ابعت رابط الصداقة بتاعك لحد.
              </p>
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="touch-press px-4 py-2.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
              >
                ابدأ بإضافة صديق ←
              </button>
            </div>
          )}
          {friendsList.map((f) => (
            <div key={f.profileKey} className="red-glass-panel holo-border rounded-2xl p-3.5 space-y-3">
              <div className="flex items-start gap-3">
                <Avatar name={f.name} keyId={f.profileKey} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-black text-white truncate">{f.name}</p>
                    {f.favorite && <span className="text-[11px]">⭐</span>}
                    {f.muted && <span className="text-[11px]">🔕</span>}
                  </div>
                  <p className="text-[10px] font-bold text-[#E8D6D6]/55 font-mono">{f.friendId}</p>
                  <PresencePill state={f.presence} />
                </div>
                <button
                  type="button"
                  onClick={() => setProfileKey(f.profileKey)}
                  className="px-2 py-1 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
                  aria-label="خيارات"
                >
                  ⋯
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setQuickFor([f])}
                  className="touch-press flex-1 min-w-[92px] px-3 py-2 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black cursor-pointer"
                >
                  ⚔️ تحدي
                </button>
                {roomCode ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const seat = loadSeat(roomCode);
                      const res = await friends.inviteToRoom(roomCode, seat?.session || '', [
                        { id: f.profileKey, name: f.name, committee: f.committee },
                      ]);
                      setToast(res.ok ? `اتبعتت دعوة لـ ${f.name} 📨` : 'مش قادر أبعت الدعوة دلوقتي');
                    }}
                    className="touch-press flex-1 min-w-[110px] px-3 py-2 rounded-xl bg-[#D90D0D] text-white text-[11px] font-black cursor-pointer"
                  >
                    📨 دعوة للغرفة
                  </button>
                ) : f.room ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const info = await friends.roomInfo(f.room);
                      if (!info?.ok) {
                        setToast('الغرفة مش متاحة دلوقتي');
                        return;
                      }
                      if (info.joined || info.request?.status === 'approved') {
                        onEnterRoom(f.room);
                        return;
                      }
                      if (info.room.status !== 'LOBBY') {
                        setToast('التحدي بدأ خلاص في الغرفة دي');
                        return;
                      }
                      if (info.room.playerCount >= info.room.maxPlayers) {
                        setToast('الغرفة كاملة');
                        return;
                      }
                      const res = await friends.askToJoin(f.room);
                      if (res?.ok) {
                        setToast(res.status === 'approved' ? 'اتقبلت — ادخل الغرفة' : 'اتبعت طلب الانضمام لصاحب الغرفة');
                        if (res.status === 'approved') onEnterRoom(f.room);
                      } else {
                        setToast(
                          res?.error === 'invite_only'
                            ? 'الغرفة بالدعوات بس'
                            : res?.error === 'not_friend'
                              ? 'مش مسموح تدخل الغرفة دي'
                              : 'مش قادر أطلب انضمام دلوقتي'
                        );
                      }
                    }}
                    className="touch-press flex-1 min-w-[110px] px-3 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-[#FFB3B3] text-[11px] font-black cursor-pointer"
                  >
                    🚪 طلب انضمام
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setProfileKey(f.profileKey)}
                    className="touch-press flex-1 min-w-[92px] px-3 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
                  >
                    👤 الملف
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'requests' && (
        <div className="space-y-3">
          <div className="red-glass-panel holo-border rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-black text-white">طلبات الصداقة الواردة</h3>
            {incoming.length === 0 && <p className="text-xs font-bold text-[#E8D6D6]/60">مفيش طلبات جديدة.</p>}
            {incoming.map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/25 p-2.5">
                <Avatar name={r.name} keyId={r.profileKey} size={38} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-white truncate">{r.name}</p>
                  <p className="text-[10px] font-bold text-[#E8D6D6]/55 font-mono">{r.friendId}</p>
                  <PresencePill state={r.presence} />
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await friends.accept(r.id);
                      setToast(`بقيتوا أصحاب — ${r.name} 🎉`);
                    }}
                    className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-[11px] font-black cursor-pointer"
                  >
                    قبول
                  </button>
                  <button
                    type="button"
                    onClick={() => void friends.decline(r.id)}
                    className="px-3 py-2 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB3B3] text-[11px] font-black cursor-pointer"
                  >
                    رفض
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileKey(r.profileKey)}
                    className="px-2.5 py-2 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/25 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
                  >
                    👤
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="red-glass-panel holo-border rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-black text-white">طلبات بعتّها</h3>
            {outgoing.length === 0 && <p className="text-xs font-bold text-[#E8D6D6]/60">مفيش طلبات مستنية.</p>}
            {outgoing.map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/20 p-2.5">
                <Avatar name={r.name} keyId={r.profileKey} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-white truncate">{r.name}</p>
                  <p className="text-[10px] font-bold text-[#E8D6D6]/55">{timeAgo(r.createdMs)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void friends.cancel(r.id)}
                  className="px-3 py-2 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB3B3] text-[11px] font-black cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            ))}
          </div>
          {friends.invites.length > 0 && (
            <div className="red-glass-panel holo-border rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-black text-white">دعوات تحديات</h3>
              {friends.invites.map((inv) => (
                <div key={inv.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/25 p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-black text-white">{inv.name} بيدعوك لتحدي</p>
                    <p className="text-[10px] font-bold text-[#E8D6D6]/60">
                      {inv.subjectTitle || 'كل المواد'} • {inv.playerCount}/{inv.maxPlayers} لاعب • كود {inv.roomCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await friends.respondInvite(inv.id, true);
                      if (res?.ok && res.roomCode) onEnterRoom(res.roomCode);
                    }}
                    className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-[11px] font-black cursor-pointer"
                  >
                    دخول الغرفة
                  </button>
                  <button
                    type="button"
                    onClick={() => void friends.respondInvite(inv.id, false)}
                    className="px-3 py-2 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB3B3] text-[11px] font-black cursor-pointer"
                  >
                    رفض
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'recent' && <RecentTab friends={friends} onProfile={setProfileKey} onQuick={(p) => setQuickFor([{ ...p, favorite: false, muted: false, room: '', lastSeenMs: 0, committee: '', avatar: '' } as FriendCardRow])} onToast={setToast} />}

      {tab === 'leaderboard' && <LeaderboardTab friends={friends} />}

      {addOpen && (
        <AddFriendSheet
          friends={friends}
          profile={friends.profile}
          initialQuery={prefillQuery}
          onClose={() => setAddOpen(false)}
          onToast={setToast}
          onProfile={setProfileKey}
        />
      )}

      {notifOpen && (
        <InboxSheet
          identity={identity}
          onClose={() => setNotifOpen(false)}
          onEnterRoom={onEnterRoom}
          onOpenFriends={() => setNotifOpen(false)}
        />
      )}

      {false && (
        <NotificationsSheet
          items={friends.notifications}
          onClose={() => setNotifOpen(false)}
          onRead={(id) => void friends.markRead(id)}
          onOpenRoom={onEnterRoom}
          onAnswerJoin={async (requestId, accept) => {
            const res = await friends.answerJoin(requestId, accept);
            setToast(res?.ok ? (accept ? 'اتقبل الطلب — هيقدر يدخل الغرفة' : 'اترفض الطلب') : 'مش قادر أرد على الطلب دلوقتي');
          }}
        />
      )}

      {privacyOpen && (
        <PrivacySheet profile={friends.profile} onSave={friends.privacy} onClose={() => setPrivacyOpen(false)} />
      )}

      {profileKey && activeProfile && (
        <FriendProfileSheet
          friend={activeProfile}
          h2h={friends.h2h}
          onClose={() => setProfileKey(null)}
          onQuick={() => {
            setProfileKey(null);
            setQuickFor([activeProfile]);
          }}
          onInvite={
            roomCode
              ? async () => {
                  const seat = loadSeat(roomCode);
                  const res = await friends.inviteToRoom(roomCode, seat?.session || '', [
                    { id: activeProfile.profileKey, name: activeProfile.name, committee: activeProfile.committee },
                  ]);
                  setToast(res.ok ? `اتبعتت دعوة لـ ${activeProfile.name} 📨` : 'مش قادر أبعت الدعوة دلوقتي');
                }
              : undefined
          }
          actions={friends}
          onToast={setToast}
        />
      )}

      {pickOpen && (
        <GroupPickSheet
          friends={friendsList}
          onClose={() => setPickOpen(false)}
          onConfirm={(picked) => {
            setPickOpen(false);
            setQuickFor(picked);
          }}
        />
      )}

      {quickFor && (
        <QuickChallengeSheet
          targets={quickFor}
          identity={identity}
          allQuestions={allQuestions}
          siteSettings={siteSettings}
          currentRoomCode={roomCode}
          onClose={() => setQuickFor(null)}
          onDone={(code) => {
            setQuickFor(null);
            onEnterRoom(code);
          }}
          friends={friends}
          onToast={setToast}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[170] px-4 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/50 text-white text-xs font-black shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ tabs ---- */

const RecentTab: React.FC<{
  friends: ReturnType<typeof useFriends>;
  onProfile: (key: string) => void;
  onQuick: (p: RecentPlayer) => void;
  onToast: (msg: string) => void;
}> = ({ friends, onProfile, onQuick, onToast }) => {
  const [rows, setRows] = useState<RecentPlayer[] | null>(null);
  useEffect(() => {
    let alive = true;
    void friends.recent().then((list) => {
      if (alive) setRows(list);
    });
    return () => {
      alive = false;
    };
  }, []);
  if (!rows) return <div className="text-xs font-bold text-[#E8D6D6]/60 p-4">بيحمّل…</div>;
  if (rows.length === 0)
    return (
      <div className="red-glass-panel holo-border rounded-2xl p-6 text-center">
        <p className="text-sm font-black text-white">لسه ملعبتش مع حد</p>
        <p className="text-xs font-bold text-[#E8D6D6]/70 mt-1">أول تحدّي تخلصه هيظهر هنا.</p>
      </div>
    );
  return (
    <div className="space-y-2">
      {rows.map((p) => (
        <div key={p.profileKey} className="red-glass-panel holo-border rounded-2xl p-3 flex items-center gap-3">
          <Avatar name={p.name} keyId={p.profileKey} size={38} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black text-white truncate">{p.name}</p>
            <p className="text-[10px] font-bold text-[#E8D6D6]/60">
              {timeAgo(p.lastMs)} • {p.matches} مواجهة •{' '}
              {p.lastResult === 'win' ? 'كسبت آخر مرة' : p.lastResult === 'loss' ? 'خسرت آخر مرة' : 'تعادل'}
            </p>
          </div>
          {p.isFriend ? (
            <button
              type="button"
              onClick={() => onProfile(p.profileKey)}
              className="px-3 py-2 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
            >
              الملف
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                const res = await friends.addFriend(p.profileKey);
                onToast(res === 'sent' ? 'اتبعت طلب صداقة 📨' : res === 'already_friends' ? 'انتم أصحاب خلاص' : 'مش قادر أبعت الطلب');
              }}
              className="px-3 py-2 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black cursor-pointer"
            >
              إضافة صديق
            </button>
          )}
          <button
            type="button"
            onClick={() => onQuick(p)}
            className="px-3 py-2 rounded-lg bg-[#D90D0D] text-white text-[11px] font-black cursor-pointer"
          >
            تحدي
          </button>
        </div>
      ))}
    </div>
  );
};

const LeaderboardTab: React.FC<{ friends: ReturnType<typeof useFriends> }> = ({ friends }) => {
  const [period, setPeriod] = useState<'week' | 'month' | 'all'>('week');
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  useEffect(() => {
    let alive = true;
    setRows(null);
    void friends.leaderboard(period).then((list) => {
      if (alive) setRows(list);
    });
    return () => {
      alive = false;
    };
  }, [period]);
  return (
    <div className="red-glass-panel holo-border rounded-2xl p-4 space-y-3">
      <div className="flex gap-2">
        {([
          ['week', 'الأسبوع'],
          ['month', 'الشهر'],
          ['all', 'العام'],
        ] as [typeof period, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setPeriod(key)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-black cursor-pointer ${
              period === key ? 'bg-[#F4F0F0] text-[#8A0A0A]' : 'bg-[#0D0102]/70 border border-[#FF4B4B]/25 text-[#E8D6D6]/80'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {!rows && <p className="text-xs font-bold text-[#E8D6D6]/60">بيحمّل…</p>}
      {rows && rows.length === 0 && <p className="text-xs font-bold text-[#E8D6D6]/60">لسه مفيش نتائج.</p>}
      {rows &&
        rows.map((r, idx) => (
          <div
            key={r.profileKey}
            className={`flex items-center gap-3 rounded-xl p-2.5 border ${
              r.isMe ? 'bg-[#D90D0D]/20 border-[#FF4B4B]/60' : 'bg-[#0D0102]/60 border-[#FF4B4B]/20'
            }`}
          >
            <span className="w-6 text-center text-xs font-black text-[#FFD6D6]">{idx + 1}</span>
            <Avatar name={r.name} keyId={r.profileKey} size={32} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-white truncate">
                {r.name} {r.isMe && <span className="text-[10px] text-[#FFB3B3]">(أنت)</span>}
              </p>
              <p className="text-[10px] font-bold text-[#E8D6D6]/60">
                {r.wins} فوز • {r.points} نقطة • {r.matches} تحدي
              </p>
            </div>
            <PresencePill state={r.presence} />
          </div>
        ))}
    </div>
  );
};

/* ---------------------------------------------------------------- sheets ---- */

const Sheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-[165] flex items-end sm:items-center justify-center p-0 sm:p-4">
    <div className="absolute inset-0 bg-[#0D0102]/88 backdrop-blur-sm" onClick={onClose} />
    <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 w-full max-w-md space-y-3 relative text-right max-h-[85vh] overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-black text-white">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق"
          className="px-2 py-1 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/35 text-[#FF4B4B] text-xs font-black cursor-pointer"
        >
          ✕
        </button>
      </div>
      {children}
    </div>
  </div>
);

const AddFriendSheet: React.FC<{
  friends: ReturnType<typeof useFriends>;
  profile: any;
  onClose: () => void;
  onToast: (msg: string) => void;
  onProfile: (key: string) => void;
  initialQuery?: string;
}> = ({ friends, profile, onClose, onToast, onProfile, initialQuery }) => {
  const [q, setQ] = useState(initialQuery || '');
  const [results, setResults] = useState<FriendSearchRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<string>('');
  const [scanMsg, setScanMsg] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const link = profile?.friendId ? friendLink(profile.profileKey, profile.friendId) : '';

  useEffect(() => {
    if (!link) return;
    let alive = true;
    void QRCode.toDataURL(link, { margin: 1, width: 220, color: { dark: '#0D0102', light: '#F4F0F0' } }).then((url) => {
      if (alive) setQr(url);
    });
    return () => {
      alive = false;
    };
  }, [link]);

  const runSearch = useCallback(async () => {
    if (q.trim().length < 1) return;
    setBusy(true);
    const rows = await friends.search(q.trim());
    setResults(rows);
    setBusy(false);
  }, [q, friends]);

  const startScan = async () => {
    const BD = (window as any).BarcodeDetector;
    if (!BD) {
      setScanMsg('المتصفح ده مش بيدعم المسح بالكاميرا — الصق رابط الصداقة تحت.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      const detector = new BD({ formats: ['qr_code'] });
      const loop = window.setInterval(async () => {
        try {
          const codes = await detector.detect(video);
          if (codes && codes.length > 0) {
            window.clearInterval(loop);
            stream.getTracks().forEach((t) => t.stop());
            const raw = String(codes[0].rawValue || '');
            const match = raw.match(/friend=([^&]+)/);
            if (match) {
              setQ(decodeURIComponent(match[1]));
              const rows = await friends.search(decodeURIComponent(match[1]));
              setResults(rows);
              setScanMsg('لقيت الكود — اختار الشخص من النتائج.');
            } else {
              setScanMsg('الكود ده مش رابط صداقة.');
            }
          }
        } catch {
          /* keep scanning */
        }
      }, 700);
    } catch {
      setScanMsg('مش قادر أفتح الكاميرا — الصق الرابط بدل كده.');
    }
  };

  return (
    <Sheet title="إضافة صديق" onClose={onClose}>
      <div className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 p-3 space-y-2">
        <p className="text-[11px] font-bold text-[#E8D6D6]/70">معرفك</p>
        <p className="text-sm font-black text-white font-mono">{profile?.friendId || '…'}</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(profile?.friendId || '');
                onToast('اتنسخ المعرف');
              } catch {
                onToast('مش قادر أنسخ — اختار النص بيدك');
              }
            }}
            className="px-3 py-2 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black cursor-pointer"
          >
            نسخ المعرف
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                onToast('اتنسخ رابط الصداقة');
              } catch {
                onToast('مش قادر أنسخ الرابط');
              }
            }}
            className="px-3 py-2 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/35 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
          >
            نسخ رابط الصداقة
          </button>
          <button
            type="button"
            onClick={() => {
              const nav = navigator as any;
              if (nav.share) void nav.share({ title: 'صداقتي على EXAM', url: link });
              else void navigator.clipboard.writeText(link).then(() => onToast('اتنسخ الرابط'));
            }}
            className="px-3 py-2 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/35 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
          >
            مشاركة
          </button>
          <button
            type="button"
            onClick={startScan}
            className="px-3 py-2 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/35 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
          >
            مسح QR
          </button>
        </div>
        {qr && <img src={qr} alt="QR" className="w-40 h-40 rounded-xl mx-auto" />}
        <video ref={videoRef} className="w-full rounded-xl hidden" muted playsInline />
        {scanMsg && <p className="text-[11px] font-bold text-[#FFB3B3]">{scanMsg}</p>}
      </div>

      <div className="space-y-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void runSearch();
          }}
          placeholder="اكتب الاسم أو معرف المستخدم (EX-123456)"
          className="w-full px-3 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-white text-xs font-bold outline-none"
        />
        <button
          type="button"
          onClick={() => void runSearch()}
          disabled={busy}
          className="w-full py-2.5 rounded-xl bg-[#D90D0D] text-white text-xs font-black cursor-pointer disabled:opacity-50"
        >
          {busy ? 'بيدوّر…' : 'دوّر 🔍'}
        </button>
      </div>

      {results && results.length === 0 && <p className="text-xs font-bold text-[#E8D6D6]/60">مفيش نتائج بالاسم ده.</p>}
      {results?.map((r) => (
        <div key={r.profileKey} className="flex items-center gap-3 rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/25 p-2.5">
          <Avatar name={r.name} keyId={r.profileKey} size={36} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black text-white truncate">
              {r.name} <span className="text-[10px] text-[#E8D6D6]/55">لجنة {r.committee}</span>
            </p>
            <p className="text-[10px] font-bold text-[#E8D6D6]/55 font-mono">{r.friendId}</p>
          </div>
          {r.relation === 'friend' ? (
            <button
              type="button"
              onClick={() => onProfile(r.profileKey)}
              className="px-3 py-2 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
            >
              صديق ✓
            </button>
          ) : r.relation === 'requested' ? (
            <span className="text-[11px] font-black text-[#E8D6D6]/60">مستني الرد</span>
          ) : r.relation === 'incoming' ? (
            <button
              type="button"
              onClick={() => {
                setTabHint();
                onProfile(r.profileKey);
              }}
              className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-[11px] font-black cursor-pointer"
            >
              عنده طلب ليك
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                const res = await friends.addFriend(r.profileKey);
                onToast(res === 'sent' ? 'اتبعت طلب صداقة 📨' : res === 'blocked' ? 'مش ممكن' : 'مش قادر أبعت الطلب');
                const rows = await friends.search(q.trim());
                setResults(rows);
              }}
              className="px-3 py-2 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black cursor-pointer"
            >
              إضافة
            </button>
          )}
        </div>
      ))}
    </Sheet>
  );
};

function setTabHint() {
  /* placeholder kept for the incoming-request shortcut above */
}

const NotificationsSheet: React.FC<{
  items: FriendNotification[];
  onClose: () => void;
  onRead: (id?: string) => void;
  onOpenRoom: (code: string) => void;
  onAnswerJoin: (requestId: string, accept: boolean) => Promise<void>;
}> = ({ items, onClose, onRead, onOpenRoom, onAnswerJoin }) => {
  const text = (n: FriendNotification) => {
    const from = n.payload?.from?.name || 'حد';
    switch (n.type) {
      case 'friend_request':
        return `${from} بعتلك طلب صداقة`;
      case 'friend_accept':
        return `${from} قبل طلب الصداقة`;
      case 'challenge_invite':
        return `${from} بيدعوك لتحدي (${n.payload?.roomCode || ''})`;
      case 'invite_answer':
        return `${from} ${n.payload?.accepted ? 'قبل' : 'رفض'} دعوة التحدي`;
      case 'join_request':
        return `${from} عايز ينضم للتحدي معاكم`;
      case 'join_answer':
        return `صاحب الغرفة ${n.payload?.accepted ? 'قبل' : 'رفض'} طلب الانضمام`;
      default:
        return 'إشعار';
    }
  };
  return (
    <Sheet title="الإشعارات" onClose={onClose}>
      <button
        type="button"
        onClick={() => onRead()}
        className="w-full py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
      >
        علّم الكل كمقروء
      </button>
      {items.length === 0 && <p className="text-xs font-bold text-[#E8D6D6]/60">مفيش إشعارات.</p>}
      {items.map((n) => (
        <div key={n.id} className={`rounded-xl p-2.5 border ${n.read ? 'bg-[#0D0102]/50 border-[#FF4B4B]/15' : 'bg-[#D90D0D]/15 border-[#FF4B4B]/50'}`}>
          <p className="text-xs font-black text-white">{text(n)}</p>
          <p className="text-[10px] font-bold text-[#E8D6D6]/55">{timeAgo(n.createdMs)}</p>
          <div className="flex gap-2 mt-1.5">
            {n.payload?.roomCode && (n.type === 'challenge_invite' || n.type === 'join_answer') && (
              <button
                type="button"
                onClick={() => {
                  onRead(n.id);
                  onOpenRoom(n.payload.roomCode);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[10px] font-black cursor-pointer"
              >
                افتح الغرفة
              </button>
            )}
            {n.type === 'join_request' && n.payload?.requestId && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    await onAnswerJoin(String(n.payload.requestId), true);
                    onRead(n.id);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black cursor-pointer"
                >
                  قبول
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onAnswerJoin(String(n.payload.requestId), false);
                    onRead(n.id);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB3B3] text-[10px] font-black cursor-pointer"
                >
                  رفض
                </button>
              </>
            )}
            {!n.read && (
              <button
                type="button"
                onClick={() => onRead(n.id)}
                className="px-2.5 py-1.5 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[10px] font-black cursor-pointer"
              >
                مقروء
              </button>
            )}
          </div>
        </div>
      ))}
    </Sheet>
  );
};

const NOTIFY_TYPES: [string, string][] = [
  ['friend_request', 'طلبات الصداقة'],
  ['friend_accept', 'قبول الصداقة'],
  ['challenge_invite', 'دعوات التحديات'],
  ['join_request', 'طلبات الانضمام لغرفتي'],
];

const PrivacySheet: React.FC<{
  profile: any;
  onSave: (patch: {
    allowRequests?: string;
    allowInvites?: string;
    presenceVisible?: boolean;
    notifyPrefs?: Record<string, boolean>;
  }) => Promise<void>;
  onClose: () => void;
}> = ({ profile, onSave, onClose }) => {
  const [allowRequests, setAllowRequests] = useState<string>(profile?.allowRequests || 'everyone');
  const [allowInvites, setAllowInvites] = useState<string>(profile?.allowInvites || 'everyone');
  const [visible, setVisible] = useState<boolean>(profile?.presenceVisible !== false);
  const [prefs, setPrefs] = useState<Record<string, boolean>>(() => {
    const base: Record<string, boolean> = {};
    NOTIFY_TYPES.forEach(([key]) => {
      base[key] = profile?.notifyPrefs?.[key] !== false;
    });
    return base;
  });
  return (
    <Sheet title="الخصوصية" onClose={onClose}>
      <div className="space-y-3">
        <div>
          <p className="text-[11px] font-bold text-[#E8D6D6]/70 mb-1">مين يقدر يبعتلك طلبات صداقة؟</p>
          <div className="flex gap-2">
            {[
              ['everyone', 'الكل'],
              ['nobody', 'محدش'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setAllowRequests(val)}
                className={`px-3 py-2 rounded-lg text-[11px] font-black cursor-pointer ${
                  allowRequests === val ? 'bg-[#F4F0F0] text-[#8A0A0A]' : 'bg-[#0D0102] border border-[#FF4B4B]/25 text-[#E8D6D6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-[11px] font-bold text-[#E8D6D6]/70 mb-1">مين يقدر يبعتلك دعوات تحديات؟</p>
          <div className="flex gap-2">
            {[
              ['everyone', 'الكل'],
              ['nobody', 'محدش'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setAllowInvites(val)}
                className={`px-3 py-2 rounded-lg text-[11px] font-black cursor-pointer ${
                  allowInvites === val ? 'bg-[#F4F0F0] text-[#8A0A0A]' : 'bg-[#0D0102] border border-[#FF4B4B]/25 text-[#E8D6D6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className={`w-full px-3 py-2.5 rounded-xl text-[11px] font-black cursor-pointer ${
            visible ? 'bg-emerald-950/60 border border-emerald-400 text-emerald-300' : 'bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6]'
          }`}
        >
          {visible ? 'حالة الاتصال ظاهرة لأصحابك' : 'حالة الاتصال مخفية'}
        </button>
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold text-[#E8D6D6]/70">أنواع الإشعارات</p>
          {NOTIFY_TYPES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPrefs((prev) => ({ ...prev, [key]: !prev[key] }))}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[11px] font-black cursor-pointer ${
                prefs[key] ? 'bg-emerald-950/50 border border-emerald-400/70 text-emerald-200' : 'bg-[#0D0102] border border-[#FF4B4B]/25 text-[#E8D6D6]/70'
              }`}
            >
              <span>{label}</span>
              <span>{prefs[key] ? '🔔 شغال' : '🔕 مكتوم'}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={async () => {
            await onSave({ allowRequests, allowInvites, presenceVisible: visible, notifyPrefs: prefs });
            onClose();
          }}
          className="w-full py-2.5 rounded-xl bg-[#D90D0D] text-white text-xs font-black cursor-pointer"
        >
          حفظ
        </button>
      </div>
    </Sheet>
  );
};

const FriendProfileSheet: React.FC<{
  friend: FriendCardRow;
  h2h: (key: string) => Promise<any>;
  onClose: () => void;
  onQuick: () => void;
  onInvite?: () => void;
  actions: ReturnType<typeof useFriends>;
  onToast: (msg: string) => void;
}> = ({ friend, h2h, onClose, onQuick, onInvite, actions, onToast }) => {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    let alive = true;
    void h2h(friend.profileKey).then((res) => {
      if (alive) setData(res);
    });
    return () => {
      alive = false;
    };
  }, [friend.profileKey]);
  const stats = data?.stats;
  return (
    <Sheet title="ملف الصديق" onClose={onClose}>
      <div className="flex items-center gap-3">
        <Avatar name={friend.name} keyId={friend.profileKey} size={54} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-black text-white truncate">{friend.name}</p>
          <p className="text-[10px] font-bold text-[#E8D6D6]/55 font-mono">{friend.friendId}</p>
          <PresencePill state={friend.presence} />
        </div>
      </div>

      <div className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 p-3">
        <p className="text-[11px] font-black text-white mb-2">المواجهات بينكم</p>
        {!stats && <p className="text-[11px] font-bold text-[#E8D6D6]/60">بيحمّل…</p>}
        {stats && (
          <>
            <div className="grid grid-cols-4 gap-1.5 text-center">
              {[
                ['مواجهات', stats.matches],
                ['كسبت', stats.wins],
                ['خسرت', stats.losses],
                ['تعادل', stats.draws],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-lg bg-[#0D0102] border border-[#FF4B4B]/20 py-1.5">
                  <p className="text-sm font-black text-white">{String(value)}</p>
                  <p className="text-[9px] font-bold text-[#E8D6D6]/60">{label}</p>
                </div>
              ))}
            </div>
            <p className="text-[10px] font-bold text-[#E8D6D6]/65 mt-2">
              نسبة الفوز {stats.winRate}% • أطول سلسلة انتصارات {stats.bestStreak}
            </p>
            {stats.last?.length > 0 && (
              <div className="mt-2 space-y-1">
                {stats.last.map((m: any) => (
                  <div key={m.code + m.finishedMs} className="flex items-center justify-between text-[10px] font-bold">
                    <span className="text-[#E8D6D6]/70">{timeAgo(m.finishedMs)}</span>
                    <span className="font-mono text-[#E8D6D6]/60">{m.myScore} - {m.theirScore}</span>
                    <span className={m.result === 'win' ? 'text-emerald-400' : m.result === 'loss' ? 'text-[#FF6B6B]' : 'text-[#E8D6D6]/70'}>
                      {m.result === 'win' ? 'فوز' : m.result === 'loss' ? 'خسارة' : 'تعادل'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onQuick} className="flex-1 min-w-[110px] px-3 py-2.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer">
          ⚔️ إعادة التحدي
        </button>
        {onInvite && (
          <button type="button" onClick={onInvite} className="flex-1 min-w-[110px] px-3 py-2.5 rounded-xl bg-[#D90D0D] text-white text-xs font-black cursor-pointer">
            📨 دعوة للغرفة
          </button>
        )}
        <button
          type="button"
          onClick={async () => {
            await actions.favorite(friend.profileKey, !friend.favorite);
            onToast(friend.favorite ? 'اتشال من المفضلة' : 'بقى في المفضلة ⭐');
          }}
          className="px-3 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
        >
          {friend.favorite ? '★' : '☆'} مفضلة
        </button>
        <button
          type="button"
          onClick={async () => {
            await actions.mute(friend.profileKey, !friend.muted);
            onToast(friend.muted ? 'اتفتح الكتم' : 'اتكتمت دعواته');
          }}
          className="px-3 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
        >
          {friend.muted ? '🔔' : '🔕'} كتم
        </button>
        <button
          type="button"
          onClick={async () => {
            await actions.remove(friend.profileKey);
            onClose();
            onToast('اتشال من الأصدقاء');
          }}
          className="px-3 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB3B3] text-[11px] font-black cursor-pointer"
        >
          إزالة
        </button>
        <button
          type="button"
          onClick={async () => {
            await actions.block(friend.profileKey);
            onClose();
            onToast('اتحظر');
          }}
          className="px-3 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB3B3] text-[11px] font-black cursor-pointer"
        >
          حظر
        </button>
      </div>
    </Sheet>
  );
};

const QuickChallengeSheet: React.FC<{
  targets: FriendCardRow[];
  identity: StudentIdentity;
  allQuestions: Record<Grade, Question[]>;
  siteSettings: any;
  currentRoomCode: string | null;
  onClose: () => void;
  onDone: (code: string) => void;
  friends: ReturnType<typeof useFriends>;
  onToast: (msg: string) => void;
}> = ({ targets, identity, allQuestions, siteSettings, currentRoomCode, onClose, onDone, friends, onToast }) => {
  const [grade, setGrade] = useState<Grade>('2');
  const [subject, setSubject] = useState<Subject | 'ALL'>('ALL');
  const [count, setCount] = useState(10);
  const [minutes, setMinutes] = useState(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subjects = useMemo(() => getSubjectsForGrade(siteSettings, grade).filter((s) => s.enabled), [siteSettings, grade]);
  const gradeTitle = grade === '1' ? 'الصف الأول' : grade === '3' ? 'الصف الثالث' : 'الصف الثاني';

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      let code = currentRoomCode || '';
      if (!code) {
        const created = await createChallengeRoom({
          hostIdentity: identity,
          maxPlayers: Math.min(4, Math.max(2, targets.length + 1)) as 2 | 3 | 4,
          grade,
          gradeTitle,
          subjectId: subject,
          subjectTitle: subject === 'ALL' ? 'كل مواد الصف' : subjects.find((s) => s.id === subject)?.title || String(subject),
          lessonFilter: 'ALL',
          difficulty: 'medium',
          questionCount: count,
          durationMinutes: minutes,
          allQuestions,
        });
        if (created.error || !created.room) {
          setError(created.error || 'مش قادر أفتح غرفة دلوقتي');
          setBusy(false);
          return;
        }
        code = created.room.code;
      }
      const targetList = targets.map((t) => ({ id: t.profileKey, name: t.name, committee: t.committee }));
      let seat = loadSeat(code);
      let res = await friends.inviteToRoom(code, seat?.session || '', targetList);
      // The old room is not ours any more (seat gone): open a fresh one instead
      // of failing in the player's face.
      if (!res.ok && (res.error === 'not_in_room' || res.error === 'not_yours' || res.error === 'not_found')) {
        code = '';
        setError(null);
      }
      if (!code) {
        const created = await createChallengeRoom({
          hostIdentity: identity,
          maxPlayers: Math.min(4, Math.max(2, targets.length + 1)) as 2 | 3 | 4,
          grade,
          gradeTitle,
          subjectId: subject,
          subjectTitle: subject === 'ALL' ? 'كل مواد الصف' : subjects.find((s) => s.id === subject)?.title || String(subject),
          lessonFilter: 'ALL',
          difficulty: 'medium',
          questionCount: count,
          durationMinutes: minutes,
          allQuestions,
        });
        if (created.error || !created.room) {
          setError(created.error || 'مش قادر أفتح غرفة دلوقتي');
          setBusy(false);
          return;
        }
        code = created.room.code;
        seat = loadSeat(code);
        res = await friends.inviteToRoom(code, seat?.session || '', targetList);
      }
      if (!res.ok) {
        setError(res.error === 'started' ? 'التحدي بدأ في الغرفة دي' : 'مش قادر أبعت الدعوات');
        setBusy(false);
        return;
      }
      onToast(`اتبعتت ${res.sent} دعوة 📨`);
      onDone(code);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={currentRoomCode ? 'دعوة للغرفة الحالية' : 'تحدي سريع'} onClose={onClose}>
      <p className="text-[11px] font-bold text-[#E8D6D6]/75">
        هتدعو: {targets.map((t) => t.name).join(' و ')}
      </p>
      {currentRoomCode ? (
        <p className="text-[11px] font-bold text-[#E8D6D6]/60">هتستخدم الغرفة اللي أنت فيها دلوقتي ({currentRoomCode}) بدل ما تعمل غرفة جديدة.</p>
      ) : (
        <div className="space-y-3">
          <div>
            <p className="text-[11px] font-bold text-[#E8D6D6]/70 mb-1">الصف</p>
            <div className="flex gap-2">
              {(['1', '2', '3'] as Grade[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrade(g)}
                  className={`px-3 py-2 rounded-lg text-[11px] font-black cursor-pointer ${
                    grade === g ? 'bg-[#F4F0F0] text-[#8A0A0A]' : 'bg-[#0D0102] border border-[#FF4B4B]/25 text-[#E8D6D6]'
                  }`}
                >
                  {g === '1' ? 'أولى' : g === '3' ? 'ثالثة' : 'ثانية'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#E8D6D6]/70 mb-1">المادة</p>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value as any)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-white text-xs font-bold"
            >
              <option value="ALL">كل مواد الصف</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <p className="text-[11px] font-bold text-[#E8D6D6]/70 mb-1">عدد الأسئلة</p>
              <div className="flex gap-1.5">
                {[5, 10, 15].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCount(n)}
                    className={`flex-1 px-2 py-2 rounded-lg text-[11px] font-black cursor-pointer ${
                      count === n ? 'bg-[#F4F0F0] text-[#8A0A0A]' : 'bg-[#0D0102] border border-[#FF4B4B]/25 text-[#E8D6D6]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1">
              <p className="text-[11px] font-bold text-[#E8D6D6]/70 mb-1">الوقت (دقيقة)</p>
              <div className="flex gap-1.5">
                {[3, 5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMinutes(n)}
                    className={`flex-1 px-2 py-2 rounded-lg text-[11px] font-black cursor-pointer ${
                      minutes === n ? 'bg-[#F4F0F0] text-[#8A0A0A]' : 'bg-[#0D0102] border border-[#FF4B4B]/25 text-[#E8D6D6]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {error && <p className="text-[11px] font-black text-[#FFB3B3]">{error}</p>}
      <button
        type="button"
        onClick={() => void send()}
        disabled={busy}
        className="w-full py-3 rounded-xl bg-[#D90D0D] text-white text-sm font-black cursor-pointer disabled:opacity-50"
      >
        {busy ? 'بيبعت…' : currentRoomCode ? 'ابعت الدعوات 📨' : 'أنشئ الغرفة وابعت الدعوات ⚔️'}
      </button>
    </Sheet>
  );
};


const GroupPickSheet: React.FC<{
  friends: FriendCardRow[];
  onClose: () => void;
  onConfirm: (picked: FriendCardRow[]) => void;
}> = ({ friends, onClose, onConfirm }) => {
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (key: string) => {
    setPicked((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 3) return prev;
      return [...prev, key];
    });
  };
  return (
    <Sheet title="تحدى أصحابك" onClose={onClose}>
      <p className="text-[11px] font-bold text-[#E8D6D6]/70">اختار من صديق واحد لثلاثة أصدقاء ({picked.length}/3)</p>
      {friends.length === 0 && <p className="text-xs font-bold text-[#E8D6D6]/60">مفيش أصحاب تختارهم لسه.</p>}
      {friends.map((f) => {
        const on = picked.includes(f.profileKey);
        return (
          <button
            key={f.profileKey}
            type="button"
            onClick={() => toggle(f.profileKey)}
            className={`w-full flex items-center gap-3 rounded-xl border p-2.5 cursor-pointer ${
              on ? 'bg-[#D90D0D]/25 border-[#FF4B4B]/70' : 'bg-[#0D0102]/70 border-[#FF4B4B]/25'
            }`}
          >
            <Avatar name={f.name} keyId={f.profileKey} size={34} />
            <span className="flex-1 text-right">
              <span className="block text-xs font-black text-white">{f.name}</span>
              <PresencePill state={f.presence} />
            </span>
            <span
              className={`w-5 h-5 rounded-md border flex items-center justify-center text-[11px] font-black ${
                on ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white' : 'border-[#FF4B4B]/40 text-transparent'
              }`}
            >
              ✓
            </span>
          </button>
        );
      })}
      <button
        type="button"
        disabled={picked.length === 0}
        onClick={() => onConfirm(friends.filter((f) => picked.includes(f.profileKey)))}
        className="w-full py-3 rounded-xl bg-[#D90D0D] text-white text-sm font-black cursor-pointer disabled:opacity-40"
      >
        كمّل ({picked.length})
      </button>
    </Sheet>
  );
};
