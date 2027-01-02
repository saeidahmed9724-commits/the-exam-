import React, { useEffect, useMemo, useState } from 'react';
import { StudentIdentity } from '../services/registrationService';
import { identityOf } from '../services/friendsApi';
import { useFriends } from '../hooks/useFriends';

/**
 * «الطلبات» — one inbox for everything waiting on this student: room invites and
 * friend requests, separated, each with its own counter, each handled right
 * here. Built for a phone: full-width buttons, no hover, nothing tiny.
 */
interface InboxSheetProps {
  identity: StudentIdentity;
  onClose: () => void;
  onEnterRoom: (code: string) => void;
  onOpenFriends?: () => void;
}

function timeAgo(ms: number): string {
  if (!ms) return '';
  const diff = Date.now() - ms;
  if (diff < 60000) return 'دلوقتي';
  if (diff < 3600000) return `من ${Math.round(diff / 60000)} دقيقة`;
  if (diff < 86400000) return `من ${Math.round(diff / 3600000)} ساعة`;
  return `من ${Math.round(diff / 86400000)} يوم`;
}

function presenceText(state?: string): string {
  switch (state) {
    case 'online':
      return '🟢 متصل الآن';
    case 'lobby':
      return '🟡 داخل غرفة انتظار';
    case 'playing':
      return '🎮 بيلعب تحدي';
    case 'exam':
      return '📚 بيحل امتحان';
    case 'idle':
      return '🌙 غير نشط';
    default:
      return '⚪ غير متصل';
  }
}

const InboxSheet: React.FC<InboxSheetProps> = ({ identity, onClose, onEnterRoom, onOpenFriends }) => {
  const friends = useFriends(identity);
  const me = useMemo(() => identityOf(identity), [identity.name, identity.committee]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'rooms' | 'friends'>('all');

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), 3200);
    return () => window.clearTimeout(t);
  }, [note]);

  // A handled or expired item never lingers: the server list is refetched after
  // every action, and anything older than the invite window is dropped here too.
  const roomInvites = friends.invites.filter((i) => i.status === 'pending');
  const incoming = friends.incoming;
  const outgoing = friends.outgoing;

  const acceptInvite = async (id: string, name: string) => {
    setBusyId(id);
    try {
      const res = await friends.respondInvite(id, true);
      if (res?.ok && res.roomCode) {
        onClose();
        onEnterRoom(res.roomCode);
        return;
      }
      setNote(`دعوة ${name} مابقتش متاحة`);
    } finally {
      setBusyId(null);
    }
  };

  const declineInvite = async (id: string, name: string) => {
    setBusyId(id);
    try {
      await friends.respondInvite(id, false);
      setNote(`رفضت دعوة ${name} — وصله إنك رفضت`);
    } finally {
      setBusyId(null);
    }
  };

  const total = roomInvites.length + incoming.length;

  return (
    <div className="fixed inset-0 z-[170] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-[#0D0102]/90 backdrop-blur-sm" onClick={onClose} />
      <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl w-full max-w-md relative text-right max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between gap-2 p-4 pb-2 border-b border-[#FF4B4B]/20">
          <div>
            <h3 className="text-base font-black text-white">الطلبات</h3>
            <p className="text-[11px] font-bold text-[#E8D6D6]/60">
              {total === 0 ? 'مفيش حاجة مستنية منك' : `${total} طلب مستني ردك`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="px-3 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-[#FF4B4B] text-sm font-black cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="flex gap-2 px-4 py-2.5">
          {([
            ['all', 'الكل'],
            ['rooms', `دعوات الغرف${roomInvites.length ? ` (${roomInvites.length})` : ''}`],
            ['friends', `طلبات الصداقة${incoming.length ? ` (${incoming.length})` : ''}`],
          ] as [typeof tab, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex-1 py-2.5 rounded-xl text-[11px] font-black cursor-pointer ${
                tab === key ? 'bg-[#F4F0F0] text-[#8A0A0A]' : 'bg-[#0D0102]/70 border border-[#FF4B4B]/25 text-[#E8D6D6]/80'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="overflow-y-auto px-4 pb-4 space-y-3">
          {friends.offline && (
            <p className="text-[11px] font-bold text-[#FFB3B3]">مش قادر أوصل للسيرفر — جرّب تاني بعد شوية.</p>
          )}

          {(tab === 'all' || tab === 'rooms') && (
            <div className="space-y-2">
              <p className="text-[11px] font-black text-[#E8D6D6]/70">دعوات الغرف</p>
              {roomInvites.length === 0 && (
                <p className="text-[11px] font-bold text-[#E8D6D6]/50">مفيش دعوات غرف مستنية.</p>
              )}
              {roomInvites.map((inv) => (
                <div key={inv.id} className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/30 p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-black text-white truncate">{inv.name} بيدعوك لتحدي</p>
                      <p className="text-[10px] font-bold text-[#E8D6D6]/60">
                        {inv.subjectTitle || 'كل مواد الصف'} • {inv.playerCount}/{inv.maxPlayers} لاعب
                      </p>
                      <p className="text-[10px] font-bold text-[#E8D6D6]/45 font-mono">كود {inv.roomCode}</p>
                    </div>
                    <span className="text-[10px] font-bold text-[#E8D6D6]/45 shrink-0">{timeAgo(inv.createdMs)}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === inv.id}
                      onClick={() => void acceptInvite(inv.id, inv.name)}
                      className="flex-1 py-3 rounded-xl bg-emerald-600 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      قبول ودخول الغرفة
                    </button>
                    <button
                      type="button"
                      disabled={busyId === inv.id}
                      onClick={() => void declineInvite(inv.id, inv.name)}
                      className="flex-1 py-3 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB3B3] text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      رفض
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {(tab === 'all' || tab === 'friends') && (
            <div className="space-y-2">
              <p className="text-[11px] font-black text-[#E8D6D6]/70">طلبات الصداقة</p>
              {incoming.length === 0 && (
                <p className="text-[11px] font-bold text-[#E8D6D6]/50">مفيش طلبات صداقة جديدة.</p>
              )}
              {incoming.map((r) => (
                <div key={r.id} className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/30 p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-black text-white truncate">{r.name}</p>
                      <p className="text-[10px] font-bold text-[#E8D6D6]/55 font-mono">{r.friendId}</p>
                      <p className="text-[10px] font-bold text-[#E8D6D6]/60">{presenceText(r.presence)}</p>
                    </div>
                    <span className="text-[10px] font-bold text-[#E8D6D6]/45 shrink-0">{timeAgo(r.createdMs)}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={async () => {
                        setBusyId(r.id);
                        try {
                          await friends.accept(r.id);
                          setNote(`بقيتوا أصحاب — ${r.name} 🎉`);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="flex-1 py-3 rounded-xl bg-emerald-600 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      قبول
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={async () => {
                        setBusyId(r.id);
                        try {
                          await friends.decline(r.id);
                          setNote('اترفض الطلب');
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="flex-1 py-3 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB3B3] text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      رفض
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFriends?.();
                      }}
                      className="px-4 py-3 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] text-xs font-black cursor-pointer"
                    >
                      👤
                    </button>
                  </div>
                </div>
              ))}

              {outgoing.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-black text-[#E8D6D6]/70">طلبات بعتّها</p>
                  {outgoing.map((o) => (
                    <div key={o.id} className="flex items-center gap-2 rounded-xl bg-[#0D0102]/50 border border-[#FF4B4B]/20 p-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-black text-white truncate">{o.name}</p>
                        <p className="text-[10px] font-bold text-[#E8D6D6]/50">مستني الرد • {timeAgo(o.createdMs)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setBusyId(o.id);
                          try {
                            await friends.cancel(o.id);
                            setNote('اتلغى الطلب');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB3B3] text-[11px] font-black cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {note && <p className="text-[11px] font-black text-[#FFD6D6]">{note}</p>}
          {me && (
            <p className="text-[10px] font-bold text-[#E8D6D6]/35 text-center pt-1">معرفك {me.profileKey ? '' : ''}{friends.profile?.friendId || ''}</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default InboxSheet;
