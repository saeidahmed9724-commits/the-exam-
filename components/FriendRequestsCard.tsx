import React, { useEffect, useMemo, useState } from 'react';
import { StudentIdentity } from '../services/registrationService';
import { friendsApi, identityOf } from '../services/friendsApi';
import { useFriends } from '../hooks/useFriends';

/**
 * The one-tap place to send and receive friend requests.
 *
 * The site is used mostly on phones, so this sits on the home screen with
 * thumb-sized buttons: incoming requests can be accepted or refused right here,
 * and a request can be sent by name or Friend ID without opening another page.
 */
const COLLAPSE_KEY = 'exam_friend_requests_collapsed_v1';

/** Closed by default; whatever the student chose sticks for the session. */
function readCollapsed(): boolean {
  try {
    const raw = localStorage.getItem(COLLAPSE_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

function writeCollapsed(value: boolean): void {
  try {
    localStorage.setItem(COLLAPSE_KEY, value ? '1' : '0');
  } catch {
    /* ignore */
  }
}

const FriendRequestsCard: React.FC<{
  identity: StudentIdentity;
  onOpenFriends: () => void;
}> = ({ identity, onOpenFriends }) => {
  const friends = useFriends(identity);
  const me = useMemo(() => identityOf(identity), [identity.name, identity.committee]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<boolean>(() => readCollapsed());

  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(null), 3000);
    return () => window.clearTimeout(t);
  }, [msg]);

  const send = async () => {
    if (!me || q.trim().length < 2) return;
    setBusy(true);
    try {
      const rows = await friends.search(q.trim());
      const hit = rows[0];
      if (!hit) {
        setMsg('مفيش طالب بالاسم أو المعرف ده');
        return;
      }
      const status = await friends.addFriend(hit.profileKey);
      setMsg(
        status === 'sent'
          ? `اتبعت طلب لـ ${hit.name} 📨`
          : status === 'already_friends'
            ? 'ده صاحبك خلاص ✅'
            : status === 'already_asked'
              ? 'مستني موافقته'
              : 'مش قادر أبعت الطلب دلوقتي'
      );
      if (status === 'sent') setQ('');
    } finally {
      setBusy(false);
    }
  };

  const incoming = friends.incoming;
  const outgoing = friends.outgoing;
  if (!me) return null;

  return (
    <div className="w-full max-w-4xl mx-auto px-1 sm:px-2 pt-2">
      <div className="red-glass-panel holo-border rounded-2xl p-3 sm:p-4 space-y-2.5 text-right">
        <button
          type="button"
          onClick={() =>
            setCollapsed((v) => {
              const next = !v;
              writeCollapsed(next);
              return next;
            })
          }
          className="w-full flex items-center justify-between gap-2 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span className="text-base">👥</span>
            <span className="text-sm font-black text-white">طلبات الصداقة</span>
            {incoming.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#D90D0D] text-white text-[10px] font-black">
                {incoming.length}
              </span>
            )}
          </span>
          <span className="text-[11px] font-bold text-[#E8D6D6]/60">{collapsed ? 'افتح ▾' : 'اقفل ▴'}</span>
        </button>

        {!collapsed && (
          <>
            {incoming.length > 0 ? (
              <div className="space-y-2">
                {incoming.map((r) => (
                  <div key={r.id} className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/30 p-2.5 space-y-2">
                    <p className="text-xs font-black text-white truncate">
                      {r.name} <span className="text-[10px] font-mono text-[#E8D6D6]/55">{r.friendId}</span>
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await friends.accept(r.id);
                          setMsg(`بقيتوا أصحاب — ${r.name} 🎉`);
                        }}
                        className="flex-1 py-3 rounded-xl bg-emerald-600 text-white text-xs font-black cursor-pointer"
                      >
                        قبول
                      </button>
                      <button
                        type="button"
                        onClick={() => void friends.decline(r.id)}
                        className="flex-1 py-3 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB3B3] text-xs font-black cursor-pointer"
                      >
                        رفض
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] font-bold text-[#E8D6D6]/60">مفيش طلبات جديدة.</p>
            )}

            <div className="flex gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void send();
                }}
                placeholder="اسم صاحبك أو EX-123456"
                className="flex-1 min-w-0 px-3 py-3 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-white text-xs font-bold outline-none"
              />
              <button
                type="button"
                onClick={() => void send()}
                disabled={busy}
                className="px-4 py-3 rounded-xl bg-[#D90D0D] text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {busy ? '…' : 'ابعت طلب'}
              </button>
            </div>

            {outgoing.length > 0 && (
              <p className="text-[10px] font-bold text-[#E8D6D6]/55">
                مستني رد: {outgoing.map((o) => o.name).join('، ')}
              </p>
            )}
            {msg && <p className="text-[11px] font-black text-[#FFD6D6]">{msg}</p>}

            <button
              type="button"
              onClick={onOpenFriends}
              className="w-full py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
            >
              كل الأصدقاء والترتيب ←
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default FriendRequestsCard;
