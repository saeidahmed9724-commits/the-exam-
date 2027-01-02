import React, { useEffect, useMemo, useState } from 'react';
import type { Grade, Question, SiteSettings } from '../types';
import type { StudentIdentity } from '../services/registrationService';
import { buildProfileKey } from '../services/profileService';
import { validateCommittee, validateName } from '../services/studentValidation';
import { createChallengeRoom, sendChallengeInvitation } from '../services/challengeService';
import {
  acceptFriendRequest,
  declineFriendRequest,
  fetchFriends,
  fetchIncomingRequests,
  removeFriend,
  sendFriendRequest,
  subscribeToPresence,
  type FriendEntry,
  type FriendRequest,
} from '../services/friendsService';

/**
 * «أصحابي» on the main page (inside «اختر وجهتك»).
 *
 * The list is the server-backed friendship list: requests, accept/decline,
 * online dots, one-tap challenge invite, and removal on both sides. Inviting a
 * friend opens a room for them behind the scenes and takes this student into it.
 */
interface FriendsCardProps {
  identity: StudentIdentity;
  siteSettings: SiteSettings;
  allQuestions: Record<Grade, Question[]>;
  onEnterRoom: (code: string) => void;
}

const GRADE_LABELS: Record<Grade, string> = {
  '1': 'الصف الأول',
  '2': 'الصف الثاني 25/26',
  '3': 'الصف الثالث',
};

export default function FriendsCard({
  identity,
  siteSettings,
  allQuestions,
  onEnterRoom,
}: FriendsCardProps) {
  const myKey = useMemo(
    () => buildProfileKey(identity.name, identity.committee),
    [identity.name, identity.committee]
  );
  const meIdent = { name: identity.name, committee: identity.committee, profileKey: myKey };

  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [onlineKeys, setOnlineKeys] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [committee, setCommittee] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      void fetchFriends(myKey).then((list) => {
        if (active) setFriends(list);
      });
      void fetchIncomingRequests(myKey).then((list) => {
        if (active) setRequests(list);
      });
    };
    load();
    const t = setInterval(load, 12000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [myKey]);

  useEffect(() => {
    if (!identity?.name) return;
    const off = subscribeToPresence({
      profileKey: myKey,
      name: identity.name,
      onOnlineChange: setOnlineKeys,
    });
    return off;
  }, [myKey, identity?.name]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const handleSendRequest = async () => {
    const result = await sendFriendRequest(meIdent, name, committee);
    if (result === 'sent') {
      setName('');
      setCommittee('');
      setToast('اتبعت طلب الصداقة — هيبقى صاحبك أول ما يوافق 📨');
    } else if (result === 'already_friends') {
      setToast('ده صاحبك خلاص ✅');
    } else if (result === 'already_asked') {
      setToast('انت بعتله طلب خلاص — مستني موافقته');
    } else if (result === 'self') {
      setToast('ده انت 😅');
    } else {
      setToast('مش عارف أبعت الطلب دلوقتي — جرّب تاني');
    }
  };

  const handleAccept = async (req: FriendRequest) => {
    const list = await acceptFriendRequest(meIdent, req);
    setFriends(list);
    setRequests((prev) => prev.filter((r) => r.id !== req.id));
    setToast(`${req.fromName} بقى صاحبك ✅`);
  };

  const handleDecline = async (req: FriendRequest) => {
    const list = await declineFriendRequest(myKey, req.id);
    setRequests(list);
    setToast('اترفض الطلب');
  };

  const handleRemove = async (friendKey: string) => {
    const list = await removeFriend(meIdent, friendKey);
    setFriends(list);
    setToast('اتشال من لستة أصحابك');
  };

  const handleInvite = async (friend: FriendEntry) => {
    setBusy(true);
    try {
      const grade: Grade = (identity.grade as Grade) || '2';
      const gradeTitle =
        siteSettings.gradesSection.items.find((g) => g.grade === grade)?.title || GRADE_LABELS[grade];
      const created = await createChallengeRoom({
        hostIdentity: identity,
        maxPlayers: 4,
        grade,
        gradeTitle,
        subjectId: 'ALL',
        subjectTitle: 'كل مواد الصف',
        lessonFilter: 'ALL',
        difficulty: 'medium',
        questionCount: 10,
        durationMinutes: 5,
        allQuestions,
      });
      if (created.error || !created.room) {
        setToast(created.error || 'مش قادر أفتح غرفة دلوقتي — جرّب تاني');
        return;
      }
      await sendChallengeInvitation({
        targetName: friend.name,
        targetCommittee: friend.committee,
        fromName: identity.name,
        fromCommittee: identity.committee,
        roomCode: created.room.code,
        subjectTitle: created.room.subjectTitle,
        gradeTitle: created.room.gradeTitle,
      });
      void sendFriendRequest(meIdent, friend.name, friend.committee);
      onEnterRoom(created.room.code);
    } finally {
      setBusy(false);
    }
  };

  const onlineCount = onlineKeys.filter((k) => friends.some((f) => f.profileKey === k)).length;
  const inputClass =
    'w-full p-2.5 bg-[#0D0102] border border-[#FF4B4B]/30 text-white rounded-xl focus:outline-none focus:border-[#FF4B4B] placeholder:text-[#E8D6D6]/65 text-sm';

  return (
    <div className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3 text-right" dir="rtl">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-black text-white">👥 أصحابي</h4>
        <span className="text-[11px] font-bold text-[#E8D6D6]/70">{onlineCount} أونلاين</span>
      </div>

      {requests.length > 0 && (
        <div className="space-y-2 rounded-xl border border-[#FF4B4B]/40 bg-[#D90D0D]/15 p-2.5">
          <p className="text-[11px] font-black text-white">📨 طلبات صداقة مستنية موافقتك</p>
          {requests.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0D0102]/70 p-2"
            >
              <span className="text-xs font-black text-white">
                {r.fromName} <span className="text-[#E8D6D6]/60">#{r.fromCommittee}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleAccept(r)}
                  className="touch-press px-3 py-1.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black cursor-pointer"
                >
                  قبول ✅
                </button>
                <button
                  type="button"
                  onClick={() => void handleDecline(r)}
                  className="touch-press px-2.5 py-1.5 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/25 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
                >
                  رفض
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="اسم صاحبك"
          className={inputClass}
        />
        <input
          type="text"
          value={committee}
          onChange={(e) => setCommittee(e.target.value)}
          placeholder="رقم اللجنة"
          inputMode="numeric"
          className={inputClass}
        />
        <button
          type="button"
          onClick={() => void handleSendRequest()}
          disabled={Boolean(validateName(name)) || Boolean(validateCommittee(committee))}
          className="touch-press px-4 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-white text-xs font-black cursor-pointer disabled:opacity-40"
        >
          ابعت طلب صداقة ＋
        </button>
      </div>

      {friends.length === 0 ? (
        <p className="text-[11px] font-bold text-[#E8D6D6]/60">
          ابعت طلب صداقة بالاسم ورقم اللجنة. أول ما يوافق، يبقى في لستتك على أي جهاز وتدعوه بضغطة من غير كود.
        </p>
      ) : (
        <div className="space-y-2">
          {friends.map((f) => {
            const online = onlineKeys.includes(f.profileKey);
            return (
              <div
                key={f.profileKey}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FF4B4B]/25 bg-[#0D0102]/70 p-2.5"
              >
                <span className="text-xs font-black text-white">
                  {online ? '🟢' : '⚪'} {f.name}{' '}
                  <span className="text-[#E8D6D6]/60">#{f.committee}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleInvite(f)}
                    className="touch-press px-3 py-1.5 rounded-lg bg-[#D90D0D] hover:bg-[#FF4B4B] text-white text-[11px] font-black cursor-pointer disabled:opacity-50"
                  >
                    دعوة ⚔️
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemove(f.profileKey)}
                    className="touch-press px-2.5 py-1.5 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/25 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {toast && (
        <p className="text-[11px] font-black text-white bg-[#D90D0D]/30 border border-[#FF4B4B]/50 rounded-xl p-2">
          {toast}
        </p>
      )}
    </div>
  );
}
