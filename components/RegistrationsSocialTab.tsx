import React from 'react';
import { supabase, supabaseEnabled } from '../services/supabaseService';

/**
 * «نشاط الأصدقاء» and «نشاط التحدي» in the admin link.
 *
 * Read-only: it reads the friendships, the requests and the challenge rooms
 * that the site already stores and never writes anything. The friends side is
 * a who-knows-who view (clusters, direct friends, friends of friends) plus the
 * event log; the challenge side is every room that actually ran, with scores.
 */

type FriendEdge = {
  aKey: string;
  bKey: string;
  aName: string;
  aCommittee: string;
  bName: string;
  bCommittee: string;
  createdMs: number;
};

type FriendRequest = {
  fromName: string;
  fromCommittee: string;
  toName: string;
  toCommittee: string;
  status: string;
  createdMs: number;
  respondedMs: number | null;
};

type RoomPlayer = {
  name: string;
  committee: string;
  score: number | null;
  maxScore: number | null;
  phase: string;
};

type ChallengeRoom = {
  code: string;
  subject: string;
  grade: string;
  questions: number;
  startedMs: number | null;
  endedMs: number | null;
  status: string;
  players: RoomPlayer[];
};

type Node = { key: string; name: string; committee: string };

type SocialPayload = {
  friends: FriendEdge[];
  requests: FriendRequest[];
  rooms: ChallengeRoom[];
  nodes: Node[];
  counts: { friends: number; requests: number; rooms: number; students: number };
};

const fmtWhen = (ms: number | null | undefined): string => {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString('ar-EG', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
};

const fmtDuration = (start: number | null, end: number | null): string => {
  if (!start || !end || end <= start) return '—';
  const mins = Math.round((end - start) / 60000);
  if (mins < 60) return `${mins} دقيقة`;
  const hours = Math.floor(mins / 60);
  return `${hours} ساعة و ${mins % 60} دقيقة`;
};

const statusLabel: Record<string, string> = {
  accepted: 'صداقة',
  pending: 'منتظر',
  refused: 'مرفوض',
  declined: 'مرفوض',
};

const RegistrationsSocialTab: React.FC<{ accessKey: string; mode: 'friends' | 'challenges' }> = ({
  accessKey,
  mode,
}) => {
  const [payload, setPayload] = React.useState<SocialPayload | null>(null);
  const [busy, setBusy] = React.useState(true);
  const [error, setError] = React.useState('');
  const [query, setQuery] = React.useState('');
  const [selected, setSelected] = React.useState<string>('');

  React.useEffect(() => {
    let alive = true;
    setBusy(true);
    setError('');
    if (!supabaseEnabled || !supabase) {
      setError('مش قادر أوصل للداتابيز');
      setBusy(false);
      return () => {
        alive = false;
      };
    }
    void supabase
      .rpc('admin_social_activity', { p_key: accessKey })
      .then(({ data, error: rpcError }) => {
        if (!alive) return;
        if (rpcError || !data) {
          setError(rpcError?.message || 'تعذر تحميل النشاط');
        } else {
          setPayload(data as SocialPayload);
        }
        setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [accessKey]);

  const normalizedQuery = query.trim().toLowerCase();

  const matches = React.useCallback(
    (name: string, committee: string): boolean =>
      !normalizedQuery || `${name} ${committee}`.toLowerCase().includes(normalizedQuery),
    [normalizedQuery]
  );

  const friendEdges = React.useMemo(() => {
    const list = payload?.friends ?? [];
    if (!normalizedQuery) return list;
    return list.filter(
      (e) => matches(e.aName, e.aCommittee) || matches(e.bName, e.bCommittee)
    );
  }, [payload, normalizedQuery, matches]);

  const requestEvents = React.useMemo(() => {
    const list = payload?.requests ?? [];
    if (!normalizedQuery) return list;
    return list.filter(
      (r) => matches(r.fromName, r.fromCommittee) || matches(r.toName, r.toCommittee)
    );
  }, [payload, normalizedQuery, matches]);

  // Who knows who: connected components over the friendship edges.
  const clusters = React.useMemo(() => {
    const edges = payload?.friends ?? [];
    const nodes = payload?.nodes ?? [];
    const adjacency = new Map<string, Set<string>>();
    edges.forEach((e) => {
      if (!adjacency.has(e.aKey)) adjacency.set(e.aKey, new Set());
      if (!adjacency.has(e.bKey)) adjacency.set(e.bKey, new Set());
      adjacency.get(e.aKey)!.add(e.bKey);
      adjacency.get(e.bKey)!.add(e.aKey);
    });
    const nameOf = new Map<string, Node>();
    nodes.forEach((n) => nameOf.set(n.key, n));
    const seen = new Set<string>();
    const groups: { keys: string[]; edges: FriendEdge[] }[] = [];
    adjacency.forEach((_, start) => {
      if (seen.has(start)) return;
      const stack = [start];
      const group: string[] = [];
      seen.add(start);
      while (stack.length) {
        const key = stack.pop()!;
        group.push(key);
        adjacency.get(key)?.forEach((next) => {
          if (!seen.has(next)) {
            seen.add(next);
            stack.push(next);
          }
        });
      }
      groups.push({
        keys: group,
        edges: edges.filter((e) => group.includes(e.aKey) && group.includes(e.bKey)),
      });
    });
    return groups.map((g) => ({
      ...g,
      members: g.keys
        .map((k) => nameOf.get(k) || { key: k, name: '—', committee: '' })
        .sort((a, b) => a.name.localeCompare(b.name, 'ar')),
    }));
  }, [payload]);

  const selectedInfo = React.useMemo(() => {
    if (!selected) return null;
    const edges = payload?.friends ?? [];
    const direct = edges
      .filter((e) => e.aKey === selected || e.bKey === selected)
      .map((e) => ({
        key: e.aKey === selected ? e.bKey : e.aKey,
        name: e.aKey === selected ? e.bName : e.aName,
        committee: e.aKey === selected ? e.bCommittee : e.aCommittee,
        createdMs: e.createdMs,
      }));
    const directKeys = new Set(direct.map((d) => d.key));
    const second = new Map<string, { name: string; committee: string; via: string }>();
    direct.forEach((d) => {
      edges
        .filter((e) => e.aKey === d.key || e.bKey === d.key)
        .forEach((e) => {
          const otherKey = e.aKey === d.key ? e.bKey : e.aKey;
          if (otherKey === selected || directKeys.has(otherKey)) return;
          second.set(otherKey, {
            name: e.aKey === d.key ? e.bName : e.aName,
            committee: e.aKey === d.key ? e.bCommittee : e.aCommittee,
            via: d.name,
          });
        });
    });
    const node = (payload?.nodes ?? []).find((n) => n.key === selected);
    return { node, direct, second: [...second.values()] };
  }, [payload, selected]);

  const rooms = React.useMemo(() => {
    const list = payload?.rooms ?? [];
    if (!normalizedQuery) return list;
    return list.filter(
      (room) =>
        room.subject.toLowerCase().includes(normalizedQuery) ||
        room.players.some((p) => matches(p.name, p.committee))
    );
  }, [payload, normalizedQuery, matches]);

  if (busy) {
    return (
      <div className="red-glass-panel rounded-2xl p-10 text-center">
        <p className="text-sm font-black text-white">جاري تحميل النشاط...</p>
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="red-glass-panel rounded-2xl p-6 text-center border border-[#FF4B4B]/50">
        <p className="text-sm font-black text-[#FF4B4B]">{error || 'مفيش بيانات'}</p>
      </div>
    );
  }

  const statCard = (label: string, value: number | string) => (
    <div className="red-glass-panel rounded-2xl p-4 text-center">
      <div className="text-2xl font-black text-white tabular-nums">{value}</div>
      <div className="text-[11px] font-bold text-[#E8D6D6]/70 mt-1">{label}</div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {mode === 'friends' ? (
          <>
            {statCard('صداقات', payload.counts.friends)}
            {statCard('طلبات', payload.counts.requests)}
            {statCard('طلاب عندهم صداقات', payload.nodes.filter((n) => payload.friends.some((e) => e.aKey === n.key || e.bKey === n.key)).length)}
            {statCard('إجمالي الطلاب في الشبكة', payload.counts.students)}
          </>
        ) : (
          <>
            {statCard('تحديات اتعملت', payload.counts.rooms)}
            {statCard('لاعبين شاركوا', new Set(payload.rooms.flatMap((r) => r.players.map((p) => p.name))).size)}
            {statCard('أسئلة اتلعبت', payload.rooms.reduce((sum, r) => sum + (r.questions || 0), 0))}
            {statCard('مواد اتحدت', new Set(payload.rooms.map((r) => r.subject).filter(Boolean)).size)}
          </>
        )}
      </div>

      <div className="red-glass-panel rounded-2xl p-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={mode === 'friends' ? 'دوّر على طالب بالاسم أو اللجنة' : 'دوّر باسم طالب أو مادة'}
          className="w-full bg-[#0D0102] border border-[#FF4B4B]/25 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-[#E8D6D6]/40 outline-none focus:border-[#FF4B4B]/60"
        />
      </div>

      {mode === 'friends' ? (
        <>
          {/* Who knows who */}
          <section className="red-glass-panel rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-black text-white">مين يعرف مين</h3>
            {clusters.length === 0 ? (
              <p className="text-xs text-[#E8D6D6]/70">مفيش صداقات مسجلة لسه.</p>
            ) : (
              clusters.map((cluster, idx) => (
                <div key={idx} className="rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/20 p-3 space-y-2">
                  <div className="text-[11px] font-black text-[#FF8D8D]">
                    مجموعة {idx + 1} · {cluster.members.length} طالب · {cluster.edges.length} صداقة
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {cluster.members.map((m) => {
                      const degree = cluster.edges.filter((e) => e.aKey === m.key || e.bKey === m.key).length;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setSelected(m.key === selected ? '' : m.key)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer ${
                            m.key === selected
                              ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                              : degree >= 2
                                ? 'bg-[#D90D0D]/25 text-white border-[#FF4B4B]/50'
                                : 'bg-[#0D0102] text-[#E8D6D6] border-[#FF4B4B]/20'
                          }`}
                          title={`${degree} صداقة مباشرة`}
                        >
                          {m.name} · #{m.committee}
                        </button>
                      );
                    })}
                  </div>
                  <svg viewBox="0 0 320 150" className="w-full max-w-[820px] mx-auto h-auto" role="img" aria-label="شبكة الصداقات">
                    {cluster.members.map((m, i) => {
                      const angle = (2 * Math.PI * i) / Math.max(1, cluster.members.length);
                      const x = 160 + Math.cos(angle) * 110;
                      const y = 75 + Math.sin(angle) * 55;
                      return { m, x, y };
                    }).map(({ m, x, y }, i, all) => (
                      <g key={m.key}>
                        {all.slice(i + 1).map((other) => {
                          const linked = cluster.edges.some(
                            (e) =>
                              (e.aKey === m.key && e.bKey === other.m.key) ||
                              (e.bKey === m.key && e.aKey === other.m.key)
                          );
                          if (!linked) return null;
                          return (
                            <line
                              key={`${m.key}-${other.m.key}`}
                              x1={x}
                              y1={y}
                              x2={other.x}
                              y2={other.y}
                              stroke="rgba(255,75,75,0.55)"
                              strokeWidth="1.5"
                            />
                          );
                        })}
                        <circle
                          cx={x}
                          cy={y}
                          r={m.key === selected ? 7 : 5}
                          fill={m.key === selected ? '#F4F0F0' : '#D90D0D'}
                          stroke="rgba(255,255,255,0.5)"
                          strokeWidth="1"
                        />
                        <text
                          x={x}
                          y={y - 11}
                          textAnchor="middle"
                          fontSize="7"
                          fill="rgba(255,255,255,0.85)"
                        >
                          {m.name.slice(0, 14)}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
              ))
            )}

            {selectedInfo && (
              <div className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/30 p-3 space-y-2">
                <div className="text-xs font-black text-white">
                  {selectedInfo.node?.name} · لجنة #{selectedInfo.node?.committee}
                </div>
                <div className="text-[11px] text-[#E8D6D6]/85">
                  يعرف مباشرة: {selectedInfo.direct.length
                    ? selectedInfo.direct.map((d) => `${d.name} (#${d.committee})`).join('، ')
                    : 'محدش'}
                </div>
                <div className="text-[11px] text-[#E8D6D6]/70">
                  ويعرف عن طريقهم: {selectedInfo.second.length
                    ? selectedInfo.second.map((s) => `${s.name} (#${s.committee}) عن طريق ${s.via}`).join('، ')
                    : 'محدش'}
                </div>
              </div>
            )}
          </section>

          {/* Event log */}
          <section className="red-glass-panel rounded-2xl p-4 space-y-2">
            <h3 className="text-sm font-black text-white">سجل نشاط الأصدقاء</h3>
            {requestEvents.map((r, i) => (
              <div key={`req-${i}`} className="rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/15 px-3 py-2 text-[11px] text-[#E8D6D6]">
                <span className="font-black text-white">{r.fromName}</span> (#{r.fromCommittee}) بعت طلب لـ{' '}
                <span className="font-black text-white">{r.toName}</span> (#{r.toCommittee}) ·{' '}
                <span className={r.status === 'accepted' ? 'text-emerald-300' : r.status === 'pending' ? 'text-amber-300' : 'text-[#FF8D8D]'}>
                  {statusLabel[r.status] || r.status}
                </span>{' '}
                · {fmtWhen(r.createdMs)}
              </div>
            ))}
            {friendEdges.map((e, i) => (
              <div key={`edge-${i}`} className="rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/15 px-3 py-2 text-[11px] text-[#E8D6D6]">
                <span className="font-black text-white">{e.aName}</span> (#{e.aCommittee}) و{' '}
                <span className="font-black text-white">{e.bName}</span> (#{e.bCommittee}) · بقوا أصحاب · {fmtWhen(e.createdMs)}
              </div>
            ))}
            {requestEvents.length === 0 && friendEdges.length === 0 && (
              <p className="text-xs text-[#E8D6D6]/70">مفيش نشاط مسجل.</p>
            )}
          </section>
        </>
      ) : (
        <section className="red-glass-panel rounded-2xl p-4 space-y-2">
          <h3 className="text-sm font-black text-white">سجل نشاط التحدي</h3>
          {rooms.length === 0 ? (
            <p className="text-xs text-[#E8D6D6]/70">مفيش تحديات اتعملت.</p>
          ) : (
            rooms.map((room) => {
              const sorted = [...room.players].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
              const winner = sorted[0];
              return (
                <article key={room.code} className="rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/20 p-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-black text-white">
                      غرفة {room.code} · {room.subject || '—'}
                    </div>
                    <div className="text-[10px] text-[#E8D6D6]/65">
                      {fmtWhen(room.startedMs)} · {fmtDuration(room.startedMs, room.endedMs)} · {room.questions} سؤال
                    </div>
                  </div>
                  <div className="text-[11px] text-[#E8D6D6]">
                    {sorted.map((p) => (
                      <span key={`${room.code}-${p.name}`} className="inline-block ml-3">
                        <span className={p.name === winner?.name ? 'font-black text-emerald-300' : 'font-bold'}>
                          {p.name}
                        </span>{' '}
                        (#{p.committee}) · {p.score ?? '—'}/{p.maxScore ?? '—'}
                      </span>
                    ))}
                  </div>
                  {winner && winner.score != null && (
                    <div className="text-[10px] font-black text-emerald-300">الفايز: {winner.name}</div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}
    </div>
  );
};

export default RegistrationsSocialTab;
