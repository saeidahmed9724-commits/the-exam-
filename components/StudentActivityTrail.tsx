import React, { useCallback, useEffect, useState } from 'react';
import {
  fetchStudentActivity,
  StudentActivityEvent,
} from '../services/activityService';

interface Props {
  accessKey?: string;
  name: string;
  committee: string;
}

const KIND_META: Record<string, { icon: string; tag: string; tone: string }> = {
  entry: { icon: '🚪', tag: 'دخول الموقع', tone: 'text-sky-300 border-sky-500/35 bg-sky-950/40' },
  nav: { icon: '🧭', tag: 'تنقل', tone: 'text-[#E8D6D6] border-white/15 bg-[#2A0306]/60' },
  subject: { icon: '📚', tag: 'مادة', tone: 'text-amber-300 border-amber-500/35 bg-amber-950/40' },
  exam_start: { icon: '▶️', tag: 'بدء امتحان', tone: 'text-emerald-300 border-emerald-500/35 bg-emerald-950/40' },
  exam_finish: { icon: '🏁', tag: 'نتيجة', tone: 'text-[#FF4B4B] border-[#FF4B4B]/40 bg-[#2A0306]/80' },
  quiz: { icon: '🧠', tag: 'بنك الأسئلة', tone: 'text-violet-300 border-violet-500/35 bg-violet-950/40' },
  challenge: { icon: '⚔️', tag: 'تحدي', tone: 'text-amber-300 border-amber-500/35 bg-amber-950/40' },
  profile: { icon: '👤', tag: 'الملف الشخصي', tone: 'text-sky-300 border-sky-500/35 bg-sky-950/40' },
  resource: { icon: '📄', tag: 'ملف مذاكرة', tone: 'text-[#E8D6D6] border-white/15 bg-[#2A0306]/60' },
};

const FALLBACK_META = { icon: '•', tag: 'خطوة', tone: 'text-[#E8D6D6] border-white/15 bg-[#2A0306]/60' };

function timeAr(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function dayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(today) - startOf(d)) / 86400000);
  const dateText = d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
  if (diffDays === 0) return `النهاردة · ${dateText}`;
  if (diffDays === 1) return `امبارح · ${dateText}`;
  if (diffDays > 1 && diffDays < 7) return `من ${diffDays} أيام · ${dateText}`;
  return dateText;
}

function durationAr(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins <= 0) return `${secs} ث`;
  if (mins < 60) return secs ? `${mins} د ${secs} ث` : `${mins} د`;
  const hrs = Math.floor(mins / 60);
  return `${hrs} س ${mins % 60} د`;
}

function detailChips(event: StudentActivityEvent): string[] {
  const d = (event.detail || {}) as Record<string, unknown>;
  const chips: string[] = [];
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

  if (event.kind === 'exam_finish') {
    const score = num(d.score);
    const max = num(d.max);
    const pct = num(d.pct);
    if (score !== null && max !== null) chips.push(`${score} / ${max}`);
    if (pct !== null) chips.push(`${Math.round(pct)}%`);
    if (d.passed === true) chips.push('ناجح ✅');
    if (d.passed === false) chips.push('راسب ❌');
    const dur = num(d.duration);
    if (dur !== null) chips.push(`⏱️ ${durationAr(dur)}`);
    const mode = typeof d.mode === 'string' ? d.mode : null;
    if (mode) chips.push(mode);
  } else if (event.kind === 'exam_start') {
    const qs = num(d.questions);
    if (qs !== null) chips.push(`${qs} سؤال`);
    const mode = typeof d.mode === 'string' ? d.mode : null;
    if (mode) chips.push(mode);
  } else if (event.kind === 'subject') {
    const qs = num(d.questions);
    if (qs !== null) chips.push(`${qs} سؤال متاح`);
    const grade = typeof d.grade === 'string' ? d.grade : null;
    if (grade) chips.push(`الصف ${grade}`);
  }

  return chips;
}

/**
 * One student's step-by-step trail inside the site: what they opened, which
 * exam they started, the score they finished with, and when.
 */
const StudentActivityTrail: React.FC<Props> = ({ accessKey, name, committee }) => {
  const [events, setEvents] = useState<StudentActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!accessKey) {
      setError('الرابط غير مكتمل');
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await fetchStudentActivity(accessKey, name, committee);
    if (res.error) {
      setError(res.error);
      setEvents([]);
    } else {
      setError('');
      setEvents(res.events || []);
    }
    setLoading(false);
  }, [accessKey, name, committee]);

  useEffect(() => {
    void load();
  }, [load]);

  const grouped: { key: string; label: string; items: StudentActivityEvent[] }[] = [];
  events.forEach((event) => {
    const key = dayKey(event.created_at);
    const last = grouped[grouped.length - 1];
    if (last && last.key === key) last.items.push(event);
    else grouped.push({ key, label: dayLabel(event.created_at), items: [event] });
  });

  return (
    <div className="rounded-2xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
          <span>🧭</span>
          <span>خطوات الطالب داخل الموقع</span>
          {!loading && !error && (
            <span className="text-[10px] font-bold text-[#E8D6D6]/60">({events.length} خطوة)</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="px-2.5 py-1 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/35 text-[10px] font-black text-[#E8D6D6] hover:text-white disabled:opacity-50 cursor-pointer"
        >
          {loading ? '...' : '🔄 تحديث'}
        </button>
      </div>

      {loading && events.length === 0 ? (
        <p className="text-xs text-[#E8D6D6]/65 py-3 text-center">بنجيب خطوات الطالب...</p>
      ) : error ? (
        <p className="text-xs text-[#FF4B4B] py-3 text-center font-bold">{error}</p>
      ) : events.length === 0 ? (
        <p className="text-xs text-[#E8D6D6]/65 py-3 text-center">
          مفيش خطوات مسجلة للطالب ده لسه. أي فتح للموقع أو مادة أو امتحان من دلوقتي هيتسجل هنا.
        </p>
      ) : (
        <div className="space-y-3 max-h-80 overflow-y-auto custom-scrollbar pr-1">
          {grouped.map((group) => (
            <div key={group.key} className="space-y-1.5">
              <div className="text-[10px] font-black text-[#E8D6D6]/55 sticky top-0 bg-[#0D0102]/90 py-1">
                {group.label}
              </div>
              <div className="relative border-r border-[#FF4B4B]/20 pr-3 space-y-1.5">
                {group.items.map((event) => {
                  const meta = KIND_META[event.kind] || FALLBACK_META;
                  const chips = detailChips(event);
                  return (
                    <div
                      key={event.id}
                      className="flex flex-wrap items-start justify-between gap-2 p-2 rounded-xl bg-[#2A0306]/45 border border-[#FF4B4B]/12"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="text-sm leading-5 shrink-0">{meta.icon}</span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[11px] sm:text-xs font-bold text-white break-words">
                            {event.label || meta.tag}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`px-1.5 py-0.5 rounded-md border text-[9px] font-black ${meta.tone}`}
                            >
                              {meta.tag}
                            </span>
                            {event.subject && (
                              <span className="px-1.5 py-0.5 rounded-md bg-[#0D0102] border border-white/10 text-[9px] font-bold text-[#E8D6D6]/80" dir="auto">
                                {event.subject}
                              </span>
                            )}
                            {chips.map((chip, i) => (
                              <span
                                key={`${event.id}-c${i}`}
                                className="px-1.5 py-0.5 rounded-md bg-[#0D0102]/80 border border-[#FF4B4B]/25 text-[9px] font-bold text-[#E8D6D6]"
                              >
                                {chip}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-[#E8D6D6]/70 shrink-0" dir="ltr">
                        {timeAr(event.created_at)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default StudentActivityTrail;
