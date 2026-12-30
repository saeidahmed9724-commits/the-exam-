import React from 'react';
import { ExamMode, StudentProfileData } from '../types';
import { computeProfileStats, formatDurationAr } from '../services/profileService';
import { earnedBadges, improvement, totalPoints } from '../services/learningService';
import { formatRemainingMistakesLabel, getActiveMistakes } from '../services/adaptiveMistakesService';
import Glossy3DObject from './Glossy3DObject';
import ThemeLogo from './ThemeLogo';

interface StudentProfileViewProps {
  profile: StudentProfileData;
  onBack: () => void;
  onStartExam?: () => void;
  onOpenMistakesQueue?: () => void;
  onEditIdentity?: () => void;
  isAdminInspect?: boolean;
}

const MODE_LABELS: Record<ExamMode, string> = {
  FULL: 'امتحان شامل',
  MCQ: 'اختيارات فقط',
  TF: 'صح وغلط فقط',
  TRANSLATION: 'مقال / ترجمة',
};

const StudentProfileView: React.FC<StudentProfileViewProps> = ({
  profile,
  onBack,
  onStartExam,
  onOpenMistakesQueue,
  onEditIdentity,
  isAdminInspect = false,
}) => {
  const stats = computeProfileStats(profile);
  const activeMistakesCount = getActiveMistakes(profile.adaptiveMistakes).length;
  const points = totalPoints(profile.attempts);
  const overallProgress = improvement(profile.attempts);
  const badges = earnedBadges(profile.attempts);
  // First vs latest score per subject, so the student sees the change.
  const subjectProgress = new Map<string, { first: number; last: number; count: number }>();
  [...profile.attempts]
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    .forEach((a) => {
      const key = `${a.grade}::${a.subject || a.subjectTitle}`;
      const cur = subjectProgress.get(key);
      if (!cur) subjectProgress.set(key, { first: a.percentage, last: a.percentage, count: 1 });
      else {
        cur.last = a.percentage;
        cur.count += 1;
      }
    });

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5 sm:gap-7 py-2 sm:py-4 px-1 sm:px-2 pb-safe text-right">
      {/* Profile Hero Card */}
      <section className="relative red-glass-panel holo-border rounded-2xl p-5 sm:p-7 overflow-hidden animate-pop-spring">
        <div
          className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full blur-[85px] opacity-55"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, transparent 72%)' }}
        />
        <div className="pointer-events-none hidden sm:block absolute -bottom-7 -left-6 w-28 h-28 animate-float-slow opacity-80">
          <Glossy3DObject type="trophy" blurred className="w-full h-full rotate-6" />
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <ThemeLogo
              variant="icon"
              alt="EXAM COMMUNITY"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border border-[#FF4B4B]/45 shadow-[0_0_24px_rgba(217,13,13,0.45)] shrink-0 object-contain"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-xl bg-[#D90D0D]/30 border border-[#FF4B4B]/50 text-[11px] font-black text-white">
                  {isAdminInspect ? 'عرض الأدمن للبروفايل' : '✦ بروفايلي الشخصي'}
                </span>
                <span className="px-2.5 py-0.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/25 text-[11px] font-black text-[#E8D6D6]">
                  لجنة #{profile.committee}
                </span>
              </div>
              <h1 className="text-xl sm:text-3xl font-black text-white truncate">
                {isAdminInspect ? profile.name : `أهلاً يا ${profile.name}`}
              </h1>
              <p className="text-[11px] sm:text-xs text-[#E8D6D6]/75 font-medium">
                عدد مرات الدخول: {profile.visits || 1} • آخر نشاط:{' '}
                <span dir="ltr">{new Date(profile.lastSeen).toLocaleDateString('ar-EG')}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            {onOpenMistakesQueue && !isAdminInspect && (
              <button
                type="button"
                onClick={onOpenMistakesQueue}
                className="touch-press px-3.5 py-2.5 rounded-2xl bg-[#2A0306]/90 hover:bg-[#6E0508] border border-[#FF4B4B]/40 text-white text-xs sm:text-sm font-black cursor-pointer transition-colors flex items-center gap-1.5"
              >
                <span>أخطائي</span>
                <span className="px-2 py-0.5 rounded-full bg-[#D90D0D]/40 text-[11px] font-black">
                  {formatRemainingMistakesLabel(activeMistakesCount)}
                </span>
              </button>
            )}
            {onEditIdentity && !isAdminInspect && (
              <button
                type="button"
                onClick={onEditIdentity}
                className="touch-press px-3.5 py-2.5 rounded-2xl bg-[#2A0306]/90 hover:bg-[#6E0508] border border-[#FF4B4B]/40 text-white text-xs sm:text-sm font-black cursor-pointer transition-colors"
              >
                ✏️ تعديل الاسم واللجنة
              </button>
            )}
            {onStartExam && !isAdminInspect && (
              <button
                type="button"
                onClick={onStartExam}
                className="touch-press main-cta-btn shine-sweep px-4 py-2.5 text-xs sm:text-sm font-black cursor-pointer"
              >
                ابدأ امتحان جديد ←
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="touch-press px-4 py-2.5 rounded-2xl bg-[#2A0306]/90 hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white text-xs sm:text-sm font-black cursor-pointer transition-colors"
            >
              {isAdminInspect ? '← رجوع للقائمة' : '← الرئيسية'}
            </button>
          </div>
        </div>
      </section>

      {/* Rewards: points, badges, progress */}
      <section className="red-glass-panel rounded-2xl p-4 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FF4B4B]/20 pb-3">
          <div>
            <h2 className="text-base sm:text-xl font-black text-white">🏆 نقاطي وشاراتي</h2>
            <p className="text-xs text-[#E8D6D6]/75">
              {overallProgress === null
                ? 'حل امتحانين علشان يظهر تطورك'
                : `تغيّر مستواك من أول امتحان: ${overallProgress > 0 ? '+' : ''}${overallProgress} نقطة مئوية`}
            </p>
          </div>
          <div className="text-left">
            <div className="text-2xl sm:text-3xl font-black text-[#FF4B4B] tabular-nums">{points} XP</div>
            <div className="text-[11px] font-bold text-[#E8D6D6]/70">مجموع نقاطك</div>
          </div>
        </div>
        {badges.length === 0 ? (
          <p className="text-xs text-[#E8D6D6]/70">لسه مفيش شارات — أول امتحان هيفتح لك أول شارة.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {badges.map((b) => (
              <span
                key={b}
                className="rounded-full bg-[#401319] border border-[#FF4B4B]/35 px-3 py-1.5 text-white text-[11px] sm:text-xs font-black"
              >
                {b}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* 4 Summary Stat Tiles */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-1.5">
          <span className="text-[11px] sm:text-xs font-bold text-[#E8D6D6]/80 block">
            إجمالي الامتحانات
          </span>
          <div className="text-2xl sm:text-3xl font-black text-white">{stats.totalExams}</div>
          <span className="inline-block text-[11px] font-bold text-emerald-300">
            ناجح في {stats.passedExams} • متوسط {stats.avgScorePct}%
          </span>
        </div>

        <div className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-1.5">
          <span className="text-[11px] sm:text-xs font-bold text-[#E8D6D6]/80 block">
            المواد الممتحنة
          </span>
          <div className="text-2xl sm:text-3xl font-black text-white">
            {stats.uniqueSubjectsCount}
          </div>
          <span className="inline-block text-[11px] font-bold text-[#E8D6D6]/80">
            مواد مختلفة تم التدريب عليها
          </span>
        </div>

        <div className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-1.5">
          <span className="text-[11px] sm:text-xs font-bold text-[#E8D6D6]/80 block">
            الأخطاء vs الصحيح
          </span>
          <div className="text-2xl sm:text-3xl font-black text-[#FF4B4B]">
            {stats.totalWrong} <span className="text-xs sm:text-sm font-bold text-white">غلط</span>
          </div>
          <span className="inline-block text-[11px] font-bold text-emerald-300">
            {stats.totalCorrect} صح • دقة {stats.overallAccuracyPct}%
          </span>
        </div>

        <div className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-1.5">
          <span className="text-[11px] sm:text-xs font-bold text-[#E8D6D6]/80 block">
            الوقت المستغرق
          </span>
          <div className="text-xl sm:text-2xl font-black text-white">
            {formatDurationAr(stats.totalDurationSeconds)}
          </div>
          <span className="inline-block text-[11px] font-bold text-[#E8D6D6]/80">
            متوسط الامتحان: {formatDurationAr(stats.avgDurationSeconds)}
          </span>
        </div>
      </section>

      {/* Per-Subject Breakdown */}
      <section className="red-glass-panel rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-[#FF4B4B]/20 pb-3">
          <div>
            <h2 className="text-base sm:text-xl font-black text-white">
              إحصائيات المواد والأخطاء
            </h2>
            <p className="text-xs text-[#E8D6D6]/75">
              امتحنت كام مرة في كل مادة، وغلطت قد إيه، وخدت وقت قد إيه
            </p>
          </div>
        </div>

        {stats.subjects.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-[#E8D6D6]/75 font-bold">
              لم يتم أداء أي امتحانات بعد في هذا البروفايل.
            </p>
            {onStartExam && !isAdminInspect && (
              <button
                type="button"
                onClick={onStartExam}
                className="main-cta-btn px-6 py-2.5 text-xs sm:text-sm font-black cursor-pointer"
              >
                ابدأ أول امتحان الآن ←
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {stats.subjects.map((subj) => (
              <div
                key={subj.subjectKey}
                className="bg-[#2A0306]/55 border border-[#FF4B4B]/25 rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-black text-white truncate">
                      {subj.subjectTitle}
                    </h3>
                    <span className="text-[11px] text-[#E8D6D6]/70 font-bold">
                      {subj.gradeTitle} • {subj.examsCount} امتحان
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black shrink-0">
                    أعلى نتيجة {subj.bestPct}%
                  </span>
                </div>

                {(() => {
                  const prog = subjectProgress.get(subj.subjectKey);
                  if (!prog || prog.count < 2) return null;
                  const delta = Math.round(prog.last - prog.first);
                  return (
                    <div className="text-[11px] font-bold text-[#E8D6D6]/85">
                      أول مرة {Math.round(prog.first)}% → آخر مرة {Math.round(prog.last)}%{' '}
                      <span className={delta > 0 ? 'text-emerald-300 font-black' : delta < 0 ? 'text-[#FF4B4B] font-black' : 'text-white font-black'}>
                        ({delta > 0 ? '+' : ''}{delta})
                      </span>
                    </div>
                  );
                })()}

                {/* Accuracy bar */}
                <div className="w-full h-2 rounded-full bg-[#0D0102] overflow-hidden border border-[#FF4B4B]/20">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D90D0D] to-[#FF4B4B]"
                    style={{ width: `${Math.min(100, Math.max(4, subj.accuracyPct))}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[#FF4B4B] font-black">{subj.wrongCount} غلط</span>
                    <span className="text-emerald-300">{subj.correctCount} صح</span>
                    <span className="text-[#E8D6D6]/80">({subj.accuracyPct}%)</span>
                  </div>
                  <span className="text-white bg-[#0D0102]/70 px-2.5 py-0.5 rounded-lg border border-[#FF4B4B]/20">
                    ⏱️ {formatDurationAr(subj.durationSeconds)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Detailed Exam History */}
      <section className="red-glass-panel rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="border-b border-[#FF4B4B]/20 pb-3">
          <h2 className="text-base sm:text-xl font-black text-white">
            سجل الامتحانات بالتفصيل ({profile.attempts.length})
          </h2>
          <p className="text-xs text-[#E8D6D6]/75">
            كل امتحان امتحنته، النتيجة، عدد الغلطات، والمدة المستغرقة
          </p>
        </div>

        {profile.attempts.length === 0 ? (
          <p className="text-center text-xs text-[#E8D6D6]/65 py-6">لا يوجد سجل امتحانات حتى الآن.</p>
        ) : (
          <div className="space-y-2.5">
            {profile.attempts.map((att) => (
              <div
                key={att.id}
                className="bg-[#2A0306]/45 border border-[#FF4B4B]/20 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
                        att.isPassed
                          ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                          : 'bg-[#D90D0D]/30 border-[#FF4B4B]/50 text-white'
                      }`}
                    >
                      {att.isPassed ? 'ناجح ✓' : 'يحتاج مراجعة'}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-lg bg-[#0D0102]/75 border border-[#FF4B4B]/20 text-[#E8D6D6] font-bold">
                      {att.subjectTitle.includes('امتحان سريع')
                        ? '⚡ امتحان سريع'
                        : MODE_LABELS[att.mode] || att.mode}
                    </span>
                    <span className="text-[11px] text-[#E8D6D6]/65" dir="ltr">
                      {new Date(att.createdAt).toLocaleString('ar-EG')}
                    </span>
                  </div>
                  <h4 className="text-sm sm:text-base font-black text-white truncate">
                    {att.subjectTitle}
                  </h4>
                  <p className="text-xs text-[#E8D6D6]/85 font-bold">
                    {att.gradeTitle} •{' '}
                    <span className="text-emerald-300">{att.correctCount} صح</span> •{' '}
                    <span className="text-[#FF4B4B]">{att.wrongCount} غلط</span> من {att.totalQuestions}
                  </p>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0 border-t sm:border-t-0 border-[#FF4B4B]/15 pt-2 sm:pt-0">
                  <span className="text-base sm:text-lg font-black text-white">
                    {att.percentage}%{' '}
                    <span className="text-xs text-[#E8D6D6]/75">
                      ({att.totalScore}/{att.maxScore})
                    </span>
                  </span>
                  <span className="text-xs font-bold text-[#E8D6D6] bg-[#0D0102]/80 px-2.5 py-1 rounded-xl border border-[#FF4B4B]/25">
                    ⏱️ {formatDurationAr(att.durationSeconds)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default StudentProfileView;
