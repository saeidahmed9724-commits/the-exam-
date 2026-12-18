import React from 'react';
import { Grade, SiteSettings } from '../types';
import { DEFAULT_SITE_SETTINGS } from '../services/siteSettings';
import TiltCard from './TiltCard';
import Glossy3DObject from './Glossy3DObject';
import ArcQuickLauncher, { ArcLauncherItem } from './ArcQuickLauncher';

interface GradeSelectionProps {
  onSelect: (grade: Grade) => void;
  availableGrades: Grade[];
  onOpenInfo?: () => void;
  onOpenProfile?: () => void;
  onEditIdentity?: () => void;
  onOpenChallenge?: () => void;
  onOpenQuizAnswers?: () => void;
  onOpenCalendar?: () => void;
  upcomingEventsCount?: number;
  quizzesCount?: number;
  studentName?: string;
  studentCommittee?: string;
  totalBankCount?: number;
  siteSettings?: SiteSettings;
}

const QuickSvgIcon: React.FC<{ name: 'exam' | 'quiz' | 'calendar' | 'challenge' | 'profile' | 'info' }> = ({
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
  onEditIdentity,
  onOpenChallenge,
  onOpenQuizAnswers,
  onOpenCalendar,
  upcomingEventsCount = 0,
  quizzesCount = 0,
  studentName,
  studentCommittee,
  totalBankCount = 0,
  siteSettings = DEFAULT_SITE_SETTINGS,
}) => {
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
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-8 sm:gap-12 py-4 sm:py-8 px-2 pb-safe">
      {/* ====================================================================
          SECTION 1: UNBOXED HERO STAGE + SWIPEABLE QUICK LAUNCHER
         ==================================================================== */}
      <section className="relative px-1 sm:px-2 pt-2 pb-4 sm:py-6 text-center">
        {/* Subtle Single Ambient Glow Behind Brand Logo */}
        <div
          className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 w-72 h-44 sm:w-[460px] sm:h-56 rounded-full blur-[95px] opacity-45"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, #6E0508 55%, transparent 75%)' }}
        />

        <div className="relative z-10 w-full min-w-0 flex flex-col items-center max-w-4xl mx-auto space-y-5 sm:space-y-7">
          {/* Quiet Hairline Student Status Pill */}
          {studentName && (
            <div className="inline-flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 bg-[#160305]/90 border border-white/[0.09] rounded-full px-3.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_24px_rgba(0,0,0,0.45)]">
              <span className="w-2 h-2 rounded-full bg-[#FF4B4B]" />
              <span className="text-xs sm:text-sm font-black text-white">{studentName}</span>
              {studentCommittee && (
                <span className="text-[11px] font-bold text-[#E8D6D6]/65">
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
                  className="text-[11px] font-bold text-[#E8D6D6]/80 hover:text-white cursor-pointer transition-colors px-1.5 py-0.5 rounded-full hover:bg-white/10"
                >
                  تعديل
                </button>
              )}
              {onOpenProfile && (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="text-[11px] font-black text-[#FF4B4B] hover:text-white cursor-pointer transition-colors px-2 py-0.5 rounded-full bg-[#D90D0D]/20 hover:bg-[#D90D0D]"
                >
                  بروفايلي
                </button>
              )}
            </div>
          )}

          {/* Brand Logo (Clean, crisp, stationary — no decorative bounce) */}
          <img
            src="/logo.jpg"
            alt="EXAM COMMUNITY"
            width={220}
            height={106}
            className="h-16 sm:h-24 w-auto min-w-[132px] sm:min-w-[196px] rounded-2xl border border-white/15 shadow-[0_18px_45px_rgba(0,0,0,0.65),0_0_32px_rgba(217,13,13,0.28)] object-contain bg-[#0D0102]"
          />

          {/* Inverted Semi-Circle Arc Quick Launcher */}
          <ArcQuickLauncher items={quickActions} dir="rtl" />
        </div>
      </section>

      {/* ====================================================================
          SECTION 2: GRADE SELECTION / CALL TO ACTION
         ==================================================================== */}
      <section id="grade-cards-section" className="relative rounded-2xl red-glass-panel holo-border px-5 py-9 sm:px-10 sm:py-12 overflow-hidden animate-pop-spring" style={{ animationDelay: '140ms' }}>
        {/* Alternating Top-Left Radial Red Glow */}
        <div
          className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-[90px] opacity-60"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, #6E0508 45%, transparent 75%)' }}
        />

        {/* Glossy 3D Trophy */}
        <div className="pointer-events-none absolute -top-7 -right-5 sm:top-auto sm:-bottom-8 sm:-right-4 w-24 h-24 sm:w-36 sm:h-36 animate-float-slow opacity-90">
          <Glossy3DObject type="trophy" className="w-full h-full -rotate-6" />
        </div>

        <div className="relative z-10 max-w-2xl mx-auto text-center space-y-7">
          <div className="space-y-2">
            <p className="text-sm sm:text-base font-medium text-[#E8D6D6]">
              {gradesSection.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              {gradesSection.titleStart}{' '}
              <span className="red-glow-underline">{gradesSection.titleHighlight}</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4 text-right">
            {gradeItems.map((item) => {
              const unlocked = isAvailable(item.grade);
              return (
                <TiltCard
                  key={item.grade}
                  disabled={!unlocked}
                  onClick={() => unlocked && onSelect(item.grade)}
                  maxTilt={unlocked ? 8 : 0}
                  className={`touch-press rounded-2xl p-5 flex sm:flex-col items-center sm:items-center justify-between sm:justify-center gap-3 text-right sm:text-center transition-all ${
                    unlocked
                      ? 'glass-card holo-border glass-card-hover shine-sweep shine-auto cursor-pointer'
                      : 'bg-[#2A0306]/35 border border-[#FF4B4B]/15 opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="flex flex-col sm:items-center gap-1">
                    <span
                      className={`inline-block self-start sm:self-center px-2.5 py-0.5 rounded-2xl text-[10px] font-black border mb-1 ${
                        unlocked
                          ? 'bg-[#D90D0D]/30 border-[#FF4B4B]/60 text-white'
                          : 'bg-[#2A0306] border-[#FF4B4B]/20 text-[#E8D6D6]/70'
                      }`}
                    >
                      {unlocked ? '✦ متاح الآن' : 'مغلق حالياً'}
                    </span>
                    <h3 className="text-lg sm:text-xl font-black text-white">{item.title}</h3>
                    <p className="text-xs text-[#E8D6D6]/85 font-medium">{item.subtitle}</p>
                  </div>

                  {unlocked && (
                    <span className="w-9 h-9 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] font-black flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(255,75,75,0.45)]">
                      ←
                    </span>
                  )}
                </TiltCard>
              );
            })}
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={handleUniversalStart}
              className="touch-press main-cta-btn shine-sweep w-full sm:w-auto px-10 py-4 text-base sm:text-lg inline-flex items-center justify-center gap-2 cursor-pointer"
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
