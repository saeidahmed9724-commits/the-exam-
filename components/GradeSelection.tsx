import React, { useEffect, useState } from 'react';
import { CalendarEventItem, Grade, SiteSettings } from '../types';
import { formatRemainingMistakesLabel } from '../services/adaptiveMistakesService';
import { loadLocalCalendarEvents } from '../services/calendarService';
import {
  buildGrade3Subtitle,
  DEFAULT_SITE_SETTINGS,
  getSubjectsForGrade,
  isStaleGrade3Subtitle,
} from '../services/siteSettings';
import TiltCard from './TiltCard';
import Glossy3DObject from './Glossy3DObject';
import ArcQuickLauncher, { ArcLauncherItem } from './ArcQuickLauncher';
import ThemeLogo from './ThemeLogo';

interface GradeSelectionProps {
  onSelect: (grade: Grade) => void;
  availableGrades: Grade[];
  onOpenInfo?: () => void;
  onOpenProfile?: () => void;
  onOpenMistakesQueue?: () => void;
  remainingMistakesCount?: number;
  onEditIdentity?: () => void;
  onOpenChallenge?: () => void;
  onOpenQuizAnswers?: () => void;
  onOpenMostMissed?: () => void;
  onOpenCalendar?: () => void;
  upcomingEventsCount?: number;
  quizzesCount?: number;
  studentName?: string;
  studentCommittee?: string;
  totalBankCount?: number;
  siteSettings?: SiteSettings;
  onStartQuickExam?: () => void;
  /** Anonymous count of students who took an exam today. */
  studentsToday?: number | null;
  /** Nearest upcoming calendar event in the "exam" category. */
  nextExam?: CalendarEventItem | null;
  points?: number;
  improvementPct?: number | null;
}

const QuickSvgIcon: React.FC<{ name: 'exam' | 'quiz' | 'calendar' | 'challenge' | 'profile' | 'mistakes' | 'info' | 'quick' }> = ({
  name,
}) => {
  const props = {
    xmlns: 'http://www.w3.org/2000/svg',
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (name) {
    case 'exam':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case 'quiz':
      return (
        <svg {...props}>
          <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <path d="m9 14 2 2 4-4" />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...props}>
          <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
          <line x1="16" x2="16" y1="2" y2="6" />
          <line x1="8" x2="8" y1="2" y2="6" />
          <line x1="3" x2="21" y1="10" y2="10" />
          <path d="M8 14h.01M12 14h.01M16 14h.01" />
        </svg>
      );
    case 'challenge':
      return (
        <svg {...props}>
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
          <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
          <path d="M4 22h16" />
          <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
          <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
          <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
        </svg>
      );
    case 'profile':
      return (
        <svg {...props}>
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      );
    case 'mistakes':
      return (
        <svg {...props}>
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        </svg>
      );
    case 'quick':
      return (
        <svg {...props}>
          <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8Z" />
        </svg>
      );
    case 'info':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4" />
          <path d="M12 8h.01" />
        </svg>
      );
  }
};

const GradeSelection: React.FC<GradeSelectionProps> = ({
  onSelect,
  availableGrades,
  onOpenInfo,
  onOpenProfile,
  onOpenMistakesQueue,
  remainingMistakesCount = 0,
  onEditIdentity,
  onOpenChallenge,
  onOpenQuizAnswers,
  onOpenMostMissed = () => {
    if (typeof window !== 'undefined') window.location.hash = 'most-missed';
  },
  onOpenCalendar,
  upcomingEventsCount = 0,
  quizzesCount = 0,
  studentName,
  studentCommittee,
  totalBankCount = 0,
  siteSettings = DEFAULT_SITE_SETTINGS,
  onStartQuickExam,
  studentsToday = null,
  nextExam = null,
  points = 0,
  improvementPct = null,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  // Recompute the nearest exam from the cached calendar so an exam that has
  // already started today is not shown as the "next" one for the rest of the day.
  const [localNextExam, setLocalNextExam] = useState<CalendarEventItem | null>(null);
  useEffect(() => {
    const computeNextExam = () => {
      const now = Date.now();
      const events = loadLocalCalendarEvents() || [];
      const upcoming = events
        .filter((e) => e.category === 'exam')
        .map((e) => ({
          event: e,
          at: new Date(`${e.date}T${(e.time || '09:00').slice(0, 5)}:00`).getTime(),
        }))
        .filter((row) => (Number.isFinite(row.at) ? row.at > now : false))
        .sort((a, b) => a.at - b.at);
      setLocalNextExam(upcoming[0]?.event || null);
    };
    computeNextExam();
    const id = window.setInterval(computeNextExam, 60000);
    return () => window.clearInterval(id);
  }, []);
  const activeExam = localNextExam || nextExam;
  useEffect(() => {
    if (!activeExam) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeExam]);
  const examTarget = activeExam
    ? new Date(`${activeExam.date}T${(activeExam.time || '09:00').slice(0, 5)}:00`).getTime()
    : 0;
  const msLeft = Math.max(0, examTarget - nowMs);
  const daysLeft = Math.floor(msLeft / 86400000);
  const hoursLeft = Math.floor((msLeft % 86400000) / 3600000);
  const minsLeft = Math.floor((msLeft % 3600000) / 60000);
  const secsLeft = Math.floor((msLeft % 60000) / 1000);
  const gradeItems = siteSettings.gradesSection.items;
  const isAvailable = (grade: Grade) => {
    const found = gradeItems.find((g) => g.grade === grade);
    return found ? found.enabled : availableGrades.includes(grade);
  };
  const enabledGrades = gradeItems.filter((g) => g.enabled);
  const singleEnabledGrade = enabledGrades.length === 1 ? enabledGrades[0] : null;
  const primaryAvailableGrade = enabledGrades[0]?.grade || availableGrades[0] || '2';
  const { gradesSection } = siteSettings;

  const scrollToGrades = () => {
    const el = document.getElementById('grade-cards-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleUniversalStart = () => {
    if (singleEnabledGrade) {
      onSelect(singleEnabledGrade.grade);
    } else if (enabledGrades.length > 1) {
      scrollToGrades();
    } else {
      onSelect(primaryAvailableGrade);
    }
  };

  const quickActions: ArcLauncherItem[] = [
    {
      id: 'exam',
      label: 'الامتحان',
      sublabel: 'ابدأ الاختبار الآن',
      badge: `+${totalBankCount || 700}`,
      badgeTone: 'brand',
      icon: <QuickSvgIcon name="exam" />,
      onClick: handleUniversalStart,
    },
    ...(onStartQuickExam
      ? [
          {
            id: 'quick',
            label: 'امتحان سريع',
            sublabel: '10 أسئلة في 3 دقايق',
            badge: '⚡',
            badgeTone: 'brand' as const,
            icon: <QuickSvgIcon name="quick" />,
            onClick: onStartQuickExam,
          },
        ]
      : []),
    ...(onOpenQuizAnswers
      ? [
          {
            id: 'quizzes',
            label: 'الكويزات',
            sublabel: 'إجابات سريعة',
            badge: quizzesCount > 0 ? quizzesCount : null,
            badgeTone: 'success' as const,
            icon: <QuickSvgIcon name="quiz" />,
            onClick: onOpenQuizAnswers,
          },
        ]
      : []),
    ...(onOpenCalendar
      ? [
          {
            id: 'calendar',
            label: 'الكالندر',
            sublabel: 'جدول المواعيد',
            badge: upcomingEventsCount > 0 ? upcomingEventsCount : null,
            badgeTone: 'brand' as const,
            icon: <QuickSvgIcon name="calendar" />,
            onClick: onOpenCalendar,
          },
        ]
      : []),
    ...(onOpenChallenge
      ? [
          {
            id: 'challenge',
            label: 'التحدي',
            sublabel: 'مواجهة مباشرة',
            badge: 'مباشر',
            badgeTone: 'success' as const,
            icon: <QuickSvgIcon name="challenge" />,
            onClick: onOpenChallenge,
          },
        ]
      : []),
    ...(onOpenMistakesQueue
      ? [
          {
            id: 'mistakes',
            label: 'أخطائي',
            sublabel: formatRemainingMistakesLabel(remainingMistakesCount),
            badge: remainingMistakesCount > 0 ? remainingMistakesCount : null,
            badgeTone: 'brand' as const,
            icon: <QuickSvgIcon name="mistakes" />,
            onClick: onOpenMistakesQueue,
          },
        ]
      : []),
    ...(onOpenProfile
      ? [
          {
            id: 'profile',
            label: 'بروفايلي',
            sublabel: 'الدرجات والأداء',
            icon: <QuickSvgIcon name="profile" />,
            onClick: onOpenProfile,
          },
        ]
      : []),
    ...(onOpenInfo
      ? [
          {
            id: 'info',
            label: 'عن المنصة',
            sublabel: 'دليل الاستخدام',
            icon: <QuickSvgIcon name="info" />,
            onClick: onOpenInfo,
          },
        ]
      : []),
  ];

  const resolvedBottomCta = (() => {
    const raw = (gradesSection.ctaButtonText || '').trim();
    const isOldOrGenericDefault =
      !raw || raw === 'دخول الصف الثاني 25/26' || raw === 'ابدأ الامتحان حسب صفك';
    if (!isOldOrGenericDefault) return raw;
    if (enabledGrades.length > 1) return 'اختر صفك بالأعلى للبدء';
    return 'ابدأ الامتحان حسب صفك';
  })();

  return (
    <div className="w-full max-w-4xl lg:max-w-6xl xl:max-w-7xl mx-auto flex flex-col gap-8 sm:gap-12 lg:gap-14 py-4 sm:py-8 lg:py-9 px-2 sm:px-4 lg:px-6 pb-safe">
      {/* ====================================================================
          SECTION 1: UNBOXED HERO STAGE + SWIPEABLE QUICK LAUNCHER
         ==================================================================== */}
      <section className="relative px-1 sm:px-2 lg:px-0 pt-2 pb-4 sm:py-6 lg:py-4 text-center">
        {/* Subtle Single Ambient Glow Behind Brand Hero */}
        <div
          className="theme-ambient-glow pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 w-72 h-44 sm:w-[460px] lg:w-[760px] lg:h-64 rounded-full blur-[95px] lg:blur-[130px] opacity-45"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, #6E0508 55%, transparent 75%)' }}
        />

        <div className="relative z-10 w-full min-w-0 flex flex-col items-center max-w-7xl mx-auto space-y-5 sm:space-y-7 lg:space-y-8">
          {/* Symmetrical Desktop Hero Command Strip (stacked cleanly on mobile/tablet) */}
          <div className="w-full flex flex-col lg:grid lg:grid-cols-3 lg:items-center gap-4 sm:gap-6 lg:gap-8 lg:px-2">
            {/* Desktop Right (RTL Start): Student Identity & Profile Pill */}
            <div className="flex justify-center lg:justify-start order-1">
              {studentName ? (
                <div className="inline-flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 bg-[#160305]/90 border border-white/[0.09] rounded-full px-3.5 lg:px-4 py-1.5 lg:py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_24px_rgba(0,0,0,0.45)]">
                  <span className="w-2 h-2 rounded-full bg-[#FF4B4B]" />
                  <span className="text-xs sm:text-sm font-black text-white">{studentName}</span>
                  {studentCommittee && (
                    <span className="text-[11px] lg:text-xs font-bold text-[#E8D6D6]/65">
                      · لجنة #{studentCommittee}
                    </span>
                  )}
                  {(onEditIdentity || onOpenProfile) && (
                    <span className="w-px h-3.5 bg-white/15 mx-0.5" />
                  )}
                  {onEditIdentity && (
                    <button
                      type="button"
                      onClick={onEditIdentity}
                      className="text-[11px] lg:text-xs font-bold text-[#E8D6D6]/80 hover:text-white cursor-pointer transition-colors px-1.5 py-0.5 rounded-full hover:bg-white/10"
                    >
                      تعديل
                    </button>
                  )}
                  {onOpenProfile && (
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="text-[11px] lg:text-xs font-black text-[#FF4B4B] hover:text-white cursor-pointer transition-colors px-2.5 py-0.5 rounded-full bg-[#D90D0D]/20 hover:bg-[#D90D0D]"
                    >
                      بروفايلي
                    </button>
                  )}
                </div>
              ) : (
                <div className="hidden lg:flex items-center gap-2 text-xs font-bold text-[#E8D6D6]/75 bg-[#160305]/70 border border-white/[0.07] rounded-full px-4 py-2">
                  <span className="w-2 h-2 rounded-full bg-[#FF4B4B]" />
                  <span>منصة الامتحانات والتحديات التفاعلية</span>
                </div>
              )}
            </div>

            {/* Center: Brand Logo */}
            <div className="flex justify-center order-2">
              <ThemeLogo
                variant="full"
                alt="EXAM COMMUNITY"
                width={260}
                height={124}
                darkClassName="h-20 sm:h-28 lg:h-28 xl:h-32 w-auto min-w-[175px] sm:min-w-[235px] lg:min-w-[260px] object-contain bg-transparent drop-shadow-[0_14px_32px_rgba(217,13,13,0.34)]"
                lightClassName="h-20 sm:h-28 lg:h-28 xl:h-32 w-auto min-w-[175px] sm:min-w-[235px] lg:min-w-[260px] object-contain bg-transparent drop-shadow-[0_12px_28px_rgba(7,56,48,0.14)]"
              />
            </div>

            {/* Desktop Left (RTL End): Live Platform Metrics Strip */}
            <div className="hidden lg:flex items-center justify-end gap-2.5 order-3">
              <button
                type="button"
                onClick={handleUniversalStart}
                className="touch-press px-3.5 py-2 rounded-2xl bg-[#160305]/85 hover:bg-[#220508] border border-white/[0.09] hover:border-[#FF4B4B]/40 text-right transition-colors cursor-pointer"
              >
                <div className="text-[10px] font-bold text-[#D9C2C2]">بنك الأسئلة</div>
                <div className="text-sm font-black text-white tabular-nums">+{totalBankCount || 700} سؤال</div>
              </button>
              {onOpenQuizAnswers && (
                <button
                  type="button"
                  onClick={onOpenQuizAnswers}
                  className="touch-press px-3.5 py-2 rounded-2xl bg-[#160305]/85 hover:bg-[#220508] border border-white/[0.09] hover:border-[#FF4B4B]/40 text-right transition-colors cursor-pointer"
                >
                  <div className="text-[10px] font-bold text-[#D9C2C2]">الكويزات</div>
                  <div className="text-sm font-black text-white tabular-nums">{quizzesCount} متاح</div>
                </button>
              )}
              {onOpenCalendar && (
                <button
                  type="button"
                  onClick={onOpenCalendar}
                  className="touch-press px-3.5 py-2 rounded-2xl bg-[#160305]/85 hover:bg-[#220508] border border-white/[0.09] hover:border-[#FF4B4B]/40 text-right transition-colors cursor-pointer"
                >
                  <div className="text-[10px] font-bold text-[#D9C2C2]">المواعيد</div>
                  <div className="text-sm font-black text-[#FF4B4B] tabular-nums">{upcomingEventsCount} قادم</div>
                </button>
              )}
            </div>
          </div>

          {/* Inverted Semi-Circle Arc Quick Launcher */}
          <ArcQuickLauncher items={quickActions} dir="rtl" />
        </div>
      </section>

      {/* ====================================================================
          SECTION 1.5: LIVE STRIP — today's students, points, progress, next exam
         ==================================================================== */}
      <section
        dir="rtl"
        className="relative w-full rounded-2xl red-glass-panel holo-border px-4 py-4 sm:px-5 sm:py-5 text-right animate-pop-spring"
        style={{ animationDelay: '90ms' }}
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 px-3 py-2.5 space-y-1">
            <div className="text-[10px] sm:text-[11px] font-bold text-[#E8D6D6]/75">طلاب امتحنوا النهاردة</div>
            <div className="text-lg sm:text-xl font-black text-white tabular-nums">
              {studentsToday === null || studentsToday === undefined ? '—' : studentsToday}
            </div>
            <div className="text-[10px] font-bold text-emerald-300">
              {studentsToday && studentsToday > 0 ? 'الموقع شغّال دلوقتي 🔥' : 'كن أول واحد النهاردة'}
            </div>
          </div>

          <div className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 px-3 py-2.5 space-y-1">
            <div className="text-[10px] sm:text-[11px] font-bold text-[#E8D6D6]/75">نقاطي</div>
            <div className="text-lg sm:text-xl font-black text-[#FF4B4B] tabular-nums">{points} XP</div>
            <div className="text-[10px] font-bold text-[#E8D6D6]/70">من كل امتحاناتك</div>
          </div>

          <div className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 px-3 py-2.5 space-y-1">
            <div className="text-[10px] sm:text-[11px] font-bold text-[#E8D6D6]/75">تطوري</div>
            <div className="text-lg sm:text-xl font-black text-white tabular-nums">
              {improvementPct === null || improvementPct === undefined
                ? '—'
                : `${improvementPct > 0 ? '+' : ''}${improvementPct}%`}
            </div>
            <div className="text-[10px] font-bold text-[#E8D6D6]/70">
              {improvementPct === null || improvementPct === undefined ? 'حل امتحانين للمقارنة' : 'مقارنة بأول امتحان'}
            </div>
          </div>

          <div className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 px-3 py-2.5 space-y-1 col-span-2 lg:col-span-1">
            <div className="text-[10px] sm:text-[11px] font-bold text-[#E8D6D6]/75">الامتحان الرسمي القادم</div>
            {activeExam ? (
              <>
                <div className="text-xs sm:text-sm font-black text-white truncate">{activeExam.title}</div>
                {msLeft > 0 ? (
                  <div className="text-[11px] font-black text-[#FF8D8D] tabular-nums" dir="rtl">
                    {daysLeft} يوم · {hoursLeft} ساعة · {minsLeft} دقيقة · {secsLeft} ثانية
                  </div>
                ) : (
                  <div className="text-[11px] font-black text-[#E8D6D6]/80">
                    الامتحان ده بدأ بالفعل — شوف الكالندر للمواعيد الجاية
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs font-bold text-[#E8D6D6]/70">مفيش امتحان متسجل في الكالندر</div>
            )}
          </div>
        </div>

        {onStartQuickExam && (
          <button
            type="button"
            onClick={onStartQuickExam}
            className="touch-press w-full sm:w-auto mt-3 px-5 py-2.5 rounded-xl bg-[#2A0306]/90 hover:bg-[#6E0508] border border-[#FF4B4B]/40 text-white text-xs sm:text-sm font-black cursor-pointer transition-colors"
          >
            ⚡ امتحان سريع — 10 أسئلة في 3 دقائق
          </button>
        )}
      </section>

      {/* ====================================================================
          SECTION 2: GRADE SELECTION / CALL TO ACTION
         ==================================================================== */}
      <section id="grade-cards-section" className="relative rounded-2xl lg:rounded-3xl red-glass-panel holo-border px-5 py-9 sm:px-10 sm:py-12 lg:px-14 lg:py-14 overflow-hidden animate-pop-spring" style={{ animationDelay: '140ms' }}>
        {/* Alternating Top-Left Radial Ambient Glow */}
        <div
          className="theme-ambient-glow pointer-events-none absolute -top-24 -left-24 w-72 h-72 sm:w-96 sm:h-96 lg:w-[460px] lg:h-[460px] rounded-full blur-[90px] lg:blur-[120px] opacity-60"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, #6E0508 45%, transparent 75%)' }}
        />

        {/* Glossy 3D Trophy */}
        <div className="pointer-events-none absolute -top-7 -right-5 sm:top-auto sm:-bottom-8 sm:-right-4 lg:-bottom-6 lg:-right-2 w-24 h-24 sm:w-36 sm:h-36 lg:w-44 lg:h-44 animate-float-slow opacity-90">
          <Glossy3DObject type="trophy" className="w-full h-full -rotate-6" />
        </div>

        <div className="relative z-10 max-w-2xl lg:max-w-5xl xl:max-w-6xl mx-auto text-center space-y-7 lg:space-y-10">
          <div className="space-y-2 lg:space-y-3">
            <p className="text-sm sm:text-base lg:text-lg font-medium text-[#E8D6D6]">
              {gradesSection.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight">
              {gradesSection.titleStart}{' '}
              <span className="red-glow-underline">{gradesSection.titleHighlight}</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-5 lg:gap-6 xl:gap-8 text-right" data-kbnav="grid">
            {gradeItems.map((item) => {
              const unlocked = isAvailable(item.grade);
              const grade3Subjects = item.grade === '3' ? getSubjectsForGrade(siteSettings, '3') : [];
              const resolvedSubtitle =
                item.grade === '3' &&
                grade3Subjects.some((s) => s.enabled) &&
                isStaleGrade3Subtitle(item.subtitle)
                  ? buildGrade3Subtitle(grade3Subjects)
                  : item.subtitle;
              return (
                <TiltCard
                  key={item.grade}
                  disabled={!unlocked}
                  onClick={() => unlocked && onSelect(item.grade)}
                  maxTilt={unlocked ? 8 : 0}
                  className={`grade-card-tile touch-press rounded-2xl lg:rounded-3xl p-5 sm:p-6 lg:p-7 xl:p-8 flex sm:flex-col items-center sm:items-center justify-between sm:justify-between gap-3 lg:gap-5 sm:min-h-[190px] lg:min-h-[230px] text-right sm:text-center transition-all ${
                    unlocked
                      ? 'grade-card-unlocked glass-card holo-border glass-card-hover shine-sweep shine-auto cursor-pointer'
                      : 'grade-card-locked bg-[#2A0306]/55 border border-[#FF4B4B]/20 opacity-90 cursor-not-allowed'
                  }`}
                >
                  <div className="flex flex-col sm:items-center gap-1 lg:gap-2">
                    <span
                      className={`grade-card-status inline-flex items-center gap-1.5 self-start sm:self-center px-2.5 lg:px-3.5 py-0.5 lg:py-1 rounded-full text-[10px] lg:text-xs font-black border mb-1 ${
                        unlocked
                          ? 'bg-[#D90D0D]/30 border-[#FF4B4B]/60 text-white'
                          : 'bg-[#1D0407] border-[#FF4B4B]/30 text-[#E8D6D6]'
                      }`}
                    >
                      {unlocked ? (
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                      )}
                      <span>{unlocked ? 'متاح الآن' : 'مغلق حالياً'}</span>
                    </span>
                    <h3 className="grade-card-title text-lg sm:text-xl lg:text-2xl xl:text-[26px] font-black text-white leading-tight">{item.title}</h3>
                    <p className="grade-card-sub text-xs lg:text-sm text-[#E8D6D6] font-medium leading-relaxed">{resolvedSubtitle}</p>
                  </div>

                  {unlocked && (
                    <div className="flex items-center justify-center gap-2 shrink-0">
                      <span className="grade-card-cta-label hidden lg:inline text-xs font-black text-[#F4F0F0]/85">دخول الآن</span>
                      <span className="grade-card-arrow w-9 h-9 lg:w-11 lg:h-11 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] font-black flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(255,75,75,0.45)]">
                        ←
                      </span>
                    </div>
                  )}
                </TiltCard>
              );
            })}
          </div>

          {onOpenMostMissed && (
            <button
              type="button"
              onClick={onOpenMostMissed}
              className="touch-press w-full text-right rounded-2xl glass-card holo-border glass-card-hover shine-sweep p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#D90D0D]/25 border border-[#FF4B4B]/45 text-[#FF4B4B] flex items-center justify-center shrink-0">
                  <QuickSvgIcon name="mistakes" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black text-white leading-tight">
                    أكتر أسئلة الناس بتغلط فيها
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[#E8D6D6]/80 font-medium leading-relaxed mt-0.5">
                    شوف الأسئلة اللي الطلبة بيغلطوا فيها أكتر في كل مادة
                  </p>
                </div>
              </div>
              <span className="grade-card-arrow w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] font-black flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(255,75,75,0.45)]">
                ←
              </span>
            </button>
          )}

          <div className="pt-1 lg:pt-2">
            <button
              type="button"
              onClick={handleUniversalStart}
              className="touch-press main-cta-btn shine-sweep w-full sm:w-auto px-10 lg:px-14 py-4 lg:py-4 text-base sm:text-lg lg:text-xl inline-flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <span>{resolvedBottomCta}</span>
              <span>{enabledGrades.length > 1 ? '↑' : '←'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default GradeSelection;
