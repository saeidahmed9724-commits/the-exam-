import React, { useMemo, useState } from 'react';
import { formatDurationAr } from '../services/profileService';
import { computeGlobalQuestionMistakeAnalytics } from '../services/adaptiveMistakesService';
import { StudentProfileData } from '../types';
import {
  CommitteeStat,
  EnrichedStudent,
  IconArrowLeft,
  IconSearch,
  MODE_LABELS,
  pct,
  RegistrationsSummary,
} from './registrationsShared';

interface Props {
  summary: RegistrationsSummary;
  totalStudents: number;
  totalSignins: number;
  unlinkedResults: number;
  committeeStats: CommitteeStat[];
  profilesByKey?: Record<string, StudentProfileData>;
  activeCommittee: string | null;
  onSelectCommittee: (committee: string) => void;
  onInspectStudent: (student: EnrichedStudent) => void;
}

/**
 * Dedicated Analytics & Committees workspace tab so insights and the
 * committee grid never crowd the primary students table.
 */
const RegistrationsAnalyticsTab: React.FC<Props> = ({
  summary,
  totalStudents,
  totalSignins,
  unlinkedResults,
  committeeStats,
  profilesByKey = {},
  activeCommittee,
  onSelectCommittee,
  onInspectStudent,
}) => {
  const [committeeQuery, setCommitteeQuery] = useState('');

  const filteredCommittees = useMemo(() => {
    const q = committeeQuery.trim().toLowerCase();
    if (!q) return committeeStats;
    return committeeStats.filter((c) => c.committee.toLowerCase().includes(q));
  }, [committeeStats, committeeQuery]);

  const maxCommitteeCount = useMemo(
    () => Math.max(1, ...committeeStats.map((c) => c.count)),
    [committeeStats]
  );

  const globalMistakes = useMemo(
    () => computeGlobalQuestionMistakeAnalytics(profilesByKey),
    [profilesByKey]
  );
  const problematicCount = useMemo(
    () => globalMistakes.filter((m) => m.isProblematicQuestion).length,
    [globalMistakes]
  );

  // Score distribution per exam (grade + subject + mode), aggregate only.
  const scoreDistribution = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; total: number; bins: number[]; sumPct: number }
    >();
    Object.values(profilesByKey).forEach((profile) => {
      (profile.attempts || []).forEach((attempt) => {
        const max = Number(attempt.maxScore || 0);
        const score = Number(attempt.totalScore || 0);
        if (!Number.isFinite(max) || max <= 0) return;
        const pctValue = Math.max(0, Math.min(100, (score / max) * 100));
        const key = `${attempt.grade}:${attempt.subject || 'ALL'}:${attempt.mode || 'FULL'}`;
        const label = `${attempt.gradeTitle || 'الصف ' + attempt.grade} · ${attempt.subjectTitle || 'كل المواد'} · ${MODE_LABELS[attempt.mode] || attempt.mode}`;
        const entry = map.get(key) || { key, label, total: 0, bins: [0, 0, 0, 0, 0], sumPct: 0 };
        entry.total += 1;
        entry.sumPct += pctValue;
        entry.bins[Math.min(4, Math.floor(pctValue / 20))] += 1;
        map.set(key, entry);
      });
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [profilesByKey]);

  return (
    <div className="space-y-4">
      {/* Secondary Executive Metrics */}
      <section className="red-glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div>
            <h2 className="text-sm sm:text-base font-black text-white">ملخص المؤشرات العامة</h2>
            <p className="text-[11px] text-[#E8D6D6]/70">
              مؤشرات التفاعل الإجمالية ونسبة النجاح وزمن الحل المسجّل
            </p>
          </div>
          {unlinkedResults > 0 && (
            <span className="px-2.5 py-1 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 text-[11px] font-bold text-[#E8D6D6]">
              +{unlinkedResults} نتيجة عامة غير مربوطة بطالب
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 space-y-1">
            <div className="text-[11px] font-bold text-[#E8D6D6]/75">إجمالي مرات الدخول</div>
            <div className="text-2xl font-black text-white tabular-nums">{totalSignins}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 space-y-1">
            <div className="text-[11px] font-bold text-[#E8D6D6]/75">نسبة النجاح</div>
            <div className="text-2xl font-black text-emerald-400 tabular-nums">
              {summary.passRatePct}%
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 space-y-1">
            <div className="text-[11px] font-bold text-[#E8D6D6]/75">إجمالي وقت الحل</div>
            <div className="text-xl sm:text-2xl font-black text-white tabular-nums">
              {formatDurationAr(summary.totalDuration)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 space-y-1">
            <div className="text-[11px] font-bold text-[#E8D6D6]/75">لاعبو التحديات</div>
            <div className="text-2xl font-black text-amber-300 tabular-nums">
              {summary.challengers}
            </div>
          </div>
        </div>
      </section>

      {/* Score distribution per exam */}
      <section className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black text-white">توزيع درجات كل امتحان</h2>
            <p className="text-[11px] text-[#E8D6D6]/70">
              عدد الطلاب في كل شريحة — لو أغلب الطلاب تحت 40% يبقى الامتحان تقيل
            </p>
          </div>
          <span className="text-[11px] text-[#E8D6D6]/65 font-bold">{scoreDistribution.length} امتحان</span>
        </div>

        {scoreDistribution.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#0D0102]/55 border border-[#FF4B4B]/15 text-center text-xs text-[#E8D6D6]/70">
            لسه مفيش نتايج مسجّلة لعرض التوزيع.
          </div>
        ) : (
          <div className="space-y-3">
            {scoreDistribution.slice(0, 12).map((row) => {
              const avg = Math.round(row.sumPct / Math.max(1, row.total));
              const lowShare = (row.bins[0] + row.bins[1]) / Math.max(1, row.total);
              const maxBin = Math.max(1, ...row.bins);
              return (
                <div key={row.key} className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-white">{row.label}</span>
                    <span className="flex items-center gap-2 text-[11px] font-bold text-[#E8D6D6]">
                      <span className="tabular-nums">{row.total} طالب · متوسط {avg}%</span>
                      {lowShare >= 0.5 && (
                        <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/45 text-white font-black">
                          امتحان تقيل
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-end gap-1.5 h-16" dir="rtl">
                    {row.bins.map((count, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1">
                        <span className="text-[10px] font-black text-white tabular-nums">{count}</span>
                        <div
                          className={`w-full rounded-t ${i <= 1 ? 'bg-[#8A0A0A]' : i === 2 ? 'bg-[#D90D0D]' : 'bg-[#FF4B4B]'}`}
                          style={{ height: `${Math.max(3, (count / maxBin) * 36)}px` }}
                        />
                        <span className="text-[9px] font-bold text-[#E8D6D6]/70 tabular-nums">
                          {i * 20}-{i === 4 ? 100 : i * 20 + 19}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            {scoreDistribution.length > 12 && (
              <p className="text-[11px] text-[#E8D6D6]/65">بيتم عرض أعلى 12 امتحان بعدد محاولات.</p>
            )}
          </div>
        )}
      </section>

      {/* Top Performers & Most Practiced Subjects */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-black text-white">أعلى الطلاب أداءً</h2>
            <span className="text-[11px] text-[#E8D6D6]/65 font-bold">اضغط لعرض الملف</span>
          </div>

          {summary.topStudents.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#0D0102]/55 border border-[#FF4B4B]/15 text-center text-xs text-[#E8D6D6]/70">
              لا توجد امتحانات محلولة لتحديد المتفوقين بعد.
            </div>
          ) : (
            <div className="space-y-2">
              {summary.topStudents.map((item, idx) => (
                <button
                  key={item.profileKey}
                  type="button"
                  onClick={() => onInspectStudent(item)}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#0D0102]/70 hover:bg-[#2A0306]/85 border border-[#FF4B4B]/20 text-right cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="size-7 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/30 text-xs font-black text-white flex items-center justify-center shrink-0 tabular-nums">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-white truncate">
                        {item.row.name}
                      </div>
                      <div className="text-[11px] text-[#E8D6D6]/70">
                        لجنة #{item.row.committee} · {Math.max(item.row.exams, item.stats?.totalExams || 0)} امتحان
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black shrink-0 tabular-nums">
                    {pct(item.row.avg_pct ?? item.stats?.avgScorePct)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-black text-white">أكثر المواد امتحاناً</h2>
            <span className="text-[11px] text-[#E8D6D6]/65 font-bold">حسب عدد المحاولات</span>
          </div>

          {summary.topSubjects.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#0D0102]/55 border border-[#FF4B4B]/15 text-center text-xs text-[#E8D6D6]/70">
              لا توجد محاولات مزامَنة للمواد حتى الآن.
            </div>
          ) : (
            <div className="space-y-2.5">
              {summary.topSubjects.map((sub) => {
                const avg = Math.round(sub.pctSum / Math.max(1, sub.attempts));
                return (
                  <div
                    key={`${sub.gradeTitle}-${sub.title}`}
                    className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black text-white truncate">
                          {sub.title}
                        </div>
                        <div className="text-[10px] text-[#E8D6D6]/65">{sub.gradeTitle}</div>
                      </div>
                      <div className="text-left shrink-0">
                        <span className="text-xs font-black text-[#FF4B4B] tabular-nums">{avg}%</span>
                        <span className="block text-[10px] text-[#E8D6D6]/70">
                          {sub.attempts} محاولة
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#2A0306] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-l from-[#FF4B4B] to-[#D90D0D]"
                        style={{ width: `${Math.min(100, Math.max(4, avg))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Committees Breakdown */}
      <section className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-black text-white">
              توزيع الطلاب على اللجان ({committeeStats.length} لجنة)
            </h2>
            <p className="text-[11px] text-[#E8D6D6]/70">
              اضغط على أي لجنة لفتح جدول طلابها مباشرة
            </p>
          </div>
          {committeeStats.length > 6 && (
            <div className="relative w-full sm:w-64">
              <IconSearch className="size-4 text-[#E8D6D6]/60 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={committeeQuery}
                onChange={(e) => setCommitteeQuery(e.target.value)}
                placeholder="ابحث برقم اللجنة..."
                className="w-full pr-9 pl-3 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-white placeholder:text-[#E8D6D6]/55 text-xs focus:outline-none focus:border-[#FF4B4B]"
              />
            </div>
          )}
        </div>

        {filteredCommittees.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#0D0102]/55 border border-[#FF4B4B]/15 text-center text-xs text-[#E8D6D6]/70">
            لا توجد لجان مطابقة للبحث.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {filteredCommittees.map((c) => {
              const sharePct = totalStudents > 0 ? Math.round((c.count / totalStudents) * 100) : 0;
              const barPct = Math.round((c.count / maxCommitteeCount) * 100);
              const isSelected = activeCommittee === c.committee;
              return (
                <button
                  key={c.committee}
                  type="button"
                  onClick={() => onSelectCommittee(c.committee)}
                  className={`p-3.5 rounded-xl border text-right cursor-pointer transition-all space-y-2 ${
                    isSelected
                      ? 'bg-[#2A0306] border-[#FF4B4B] ring-1 ring-[#FF4B4B]/50'
                      : 'bg-[#0D0102]/70 hover:bg-[#2A0306]/75 border-[#FF4B4B]/20 hover:border-[#FF4B4B]/55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-white">لجنة #{c.committee}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FF4B4B]">
                      عرض
                      <IconArrowLeft className="size-3.5" />
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-black text-white tabular-nums">{c.count} طالب</span>
                    <span className="text-[11px] text-[#E8D6D6]/65 tabular-nums">{sharePct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#2A0306] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#FF4B4B]"
                      style={{ width: `${Math.max(8, barPct)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Most-Missed Questions & 70% Question Quality Alert */}
      <section className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black text-white">
              أكتر الأسئلة اللي الطلاب بتغلط فيها
            </h2>
            <p className="text-[11px] text-[#E8D6D6]/70">
              أي سؤال يغلط فيه 70% أو أكتر من الطلاب يظهر بتنبيه لأن المشكلة غالباً في صياغة السؤال أو مفتاحه
            </p>
          </div>
          {problematicCount > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-amber-950/80 border border-amber-400/50 text-amber-200 text-[11px] font-black">
              ⚠️ {problematicCount} سؤال بنسبة خطأ ≥ 70%
            </span>
          )}
        </div>

        {globalMistakes.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#0D0102]/55 border border-[#FF4B4B]/15 text-center text-xs text-[#E8D6D6]/70">
            ستظهر هنا إحصائيات الأسئلة الأكثر خطأً فور إتمام الطلاب للامتحانات بعد التحديث.
          </div>
        ) : (
          <div className="space-y-2.5">
            {globalMistakes.slice(0, 15).map((q, idx) => (
              <div
                key={q.questionId}
                className={`p-3.5 rounded-xl border space-y-2 ${
                  q.isProblematicQuestion
                    ? 'bg-amber-950/35 border-amber-400/55'
                    : 'bg-[#0D0102]/70 border-[#FF4B4B]/20'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-lg bg-[#2A0306] text-[11px] font-black text-white tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="text-[11px] font-bold text-[#E8D6D6]/80">
                      {q.subjectTitle || (q.subject ? String(q.subject) : `الصف ${q.grade}`)}
                    </span>
                    {q.isProblematicQuestion && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/55 text-amber-200 text-[10px] font-black">
                        ⚠️ مشكلة في السؤال ({q.errorRatePct}% غلطوا فيه)
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] font-black tabular-nums text-white">
                    <span className={q.errorRatePct >= 70 ? 'text-amber-300' : 'text-[#FF4B4B]'}>
                      {q.studentsWrong} من {q.studentsAttempted} طالب ({q.errorRatePct}%)
                    </span>
                    <span className="text-[#E8D6D6]/60 mx-1.5">·</span>
                    <span className="text-[#E8D6D6]/80">{q.totalWrong} خطأ</span>
                  </div>
                </div>

                <p className="text-xs sm:text-sm font-bold text-white leading-relaxed">{q.text}</p>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {q.wrongStudents.slice(0, 8).map((s) => (
                    <span
                      key={s.profileKey}
                      className="px-2 py-0.5 rounded-lg bg-white/[0.06] border border-white/10 text-[10px] font-bold text-[#E8D6D6]"
                    >
                      {s.name} (#{s.committee}) ×{s.wrongCount}
                      {s.mastered ? ' ✓' : ''}
                    </span>
                  ))}
                  {q.wrongStudents.length > 8 && (
                    <span className="text-[10px] font-bold text-[#E8D6D6]/65">
                      +{q.wrongStudents.length - 8} آخرين
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default RegistrationsAnalyticsTab;
