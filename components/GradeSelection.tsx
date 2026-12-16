import React, { useRef, useState } from 'react';
import { Grade, SiteSettings } from '../types';
import { DEFAULT_SITE_SETTINGS } from '../services/siteSettings';
import TiltCard from './TiltCard';
import Glossy3DObject from './Glossy3DObject';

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

interface QuickIconAction {
  id: string;
  label: string;
  sublabel: string;
  badge?: string | number | null;
  badgeTone?: 'brand' | 'success' | 'neutral';
  icon: React.ReactNode;
  featured?: boolean;
  onClick: () => void;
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

const SparkleBullet: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <li className="flex items-start gap-3 text-right">
    <span className="text-white text-base sm:text-lg leading-none mt-1 shrink-0 drop-shadow-[0_0_8px_rgba(255,75,75,0.85)]">
      ✦
    </span>
    <span className="text-sm sm:text-base text-[#E8D6D6] font-medium leading-relaxed">
      {children}
    </span>
  </li>
);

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
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ isDown: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });
  const [scrollProgress, setScrollProgress] = useState(0);

  const gradeItems = siteSettings.gradesSection.items;
  const isAvailable = (grade: Grade) => {
    const found = gradeItems.find((g) => g.grade === grade);
    return found ? found.enabled : availableGrades.includes(grade);
  };
  const enabledGrades = gradeItems.filter((g) => g.enabled);
  const singleEnabledGrade = enabledGrades.length === 1 ? enabledGrades[0] : null;
  const primaryAvailableGrade = enabledGrades[0]?.grade || availableGrades[0] || '2';
  const { about, gradesSection } = siteSettings;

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

  const quickActions: QuickIconAction[] = [
    {
      id: 'exam',
      label: 'الامتحان',
      sublabel: 'ابدأ الاختبار الآن',
      badge: `+${totalBankCount || 700}`,
      badgeTone: 'brand',
      icon: <QuickSvgIcon name="exam" />,
      featured: true,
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

  const updateScrollProgress = () => {
    const el = carouselRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setScrollProgress(0);
      return;
    }
    const ratio = Math.min(1, Math.max(0, Math.abs(el.scrollLeft) / maxScroll));
    setScrollProgress(ratio);
  };

  const nudgeCarousel = (direction: 'prev' | 'next') => {
    const el = carouselRef.current;
    if (!el) return;
    // In RTL containers, scrolling left moves forward (negative in Chromium/Safari)
    const step = Math.max(220, Math.round(el.clientWidth * 0.65));
    el.scrollBy({
      left: direction === 'next' ? -step : step,
      behavior: 'smooth',
    });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = carouselRef.current;
    if (!el) return;
    dragStateRef.current = {
      isDown: true,
      startX: e.pageX,
      scrollLeft: el.scrollLeft,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = carouselRef.current;
    if (!el || !dragStateRef.current.isDown) return;
    const dx = e.pageX - dragStateRef.current.startX;
    if (Math.abs(dx) > 6) dragStateRef.current.moved = true;
    el.scrollLeft = dragStateRef.current.scrollLeft - dx;
  };

  const handleMouseUpOrLeave = () => {
    dragStateRef.current.isDown = false;
  };

  const resolvedBottomCta = (() => {
    const raw = (gradesSection.ctaButtonText || '').trim();
    const isOldOrGenericDefault =
      !raw || raw === 'دخول الصف الثاني 25/26' || raw === 'ابدأ الامتحان حسب صفك';
    if (!isOldOrGenericDefault) return raw;
    if (enabledGrades.length > 1) return 'اختر صفك بالأعلى للبدء';
    return 'ابدأ الامتحان حسب صفك';
  })();

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-12 sm:gap-20 py-4 sm:py-8 px-2 pb-safe">
      {/* ====================================================================
          SECTION 1: HERO (Radial Glow Top-Right + Glossy 3D Crown)
         ==================================================================== */}
      <section className="relative rounded-2xl red-glass-panel px-4 py-6 sm:px-8 sm:py-10 text-center overflow-hidden">
        {/* Top-Right Radial Red Glow */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-[80px] opacity-55"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, #6E0508 45%, transparent 72%)' }}
        />

        {/* Glossy 3D Object (subtle ambient depth) */}
        <div className="pointer-events-none absolute -top-7 -left-7 sm:-top-8 sm:-left-6 w-20 h-20 sm:w-32 sm:h-32 animate-float-slow opacity-75">
          <Glossy3DObject type="crown" className="w-full h-full -rotate-12" />
        </div>

        <div className="relative z-10 w-full min-w-0 flex flex-col items-center max-w-3xl mx-auto space-y-4 sm:space-y-6">
          {/* Personalized Student Welcome Banner */}
          {studentName && (
            <div className="w-full max-w-xl bg-[#1A0305]/90 border border-[#FF4B4B]/30 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
              <div className="flex items-center gap-2.5 min-w-0 text-right">
                <span className="w-9 h-9 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center font-black text-base shrink-0">
                  👋
                </span>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-black text-white truncate">
                    أهلاً يا {studentName}
                  </p>
                  {studentCommittee && (
                    <p className="text-[11px] font-bold text-[#E8D6D6]/75">
                      لجنة #{studentCommittee}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onEditIdentity && (
                  <button
                    type="button"
                    onClick={onEditIdentity}
                    className="touch-press px-3 py-1.5 rounded-xl bg-[#0D0102]/85 border border-[#FF4B4B]/30 text-[#F4F0F0] hover:bg-[#D90D0D] text-[11px] sm:text-xs font-black cursor-pointer transition-colors"
                    title="تعديل الاسم أو رقم اللجنة"
                  >
                    ✏️ تعديل البيانات
                  </button>
                )}
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="touch-press px-3 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] hover:bg-white text-[11px] sm:text-xs font-black cursor-pointer shrink-0 shadow-[0_4px_14px_rgba(255,75,75,0.3)]"
                  >
                    👤 بروفايلي
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Brand Logo Showcase (Preserved cleanly with fixed intrinsic aspect to avoid decode shift) */}
          <img
            src="/logo.jpg"
            alt="EXAM COMMUNITY"
            width={208}
            height={100}
            className="h-16 sm:h-24 w-auto min-w-[132px] sm:min-w-[196px] rounded-2xl border border-[#FF4B4B]/30 shadow-[0_12px_32px_rgba(217,13,13,0.4)] animate-float-slow object-contain bg-[#0D0102]"
          />

          {/* Atlas-Inspired Horizontal Swipeable Navigation Strip */}
          <div className="w-full min-w-0 space-y-3 pt-1">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2 text-right">
                <span className="w-1.5 h-4 rounded-full bg-[#FF4B4B]" />
                <span className="text-xs sm:text-sm font-black text-white">الوصول السريع</span>
                <span className="text-[11px] font-bold text-[#E8D6D6]/60 hidden sm:inline">
                  • اسحب يمين أو شمال
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => nudgeCarousel('prev')}
                  aria-label="التمرير لليمين"
                  className="touch-press w-8 h-8 rounded-full bg-[#1A0305] hover:bg-[#D90D0D] border border-white/15 hover:border-[#FF4B4B] text-white text-xs font-black flex items-center justify-center cursor-pointer transition-colors"
                >
                  →
                </button>
                <button
                  type="button"
                  onClick={() => nudgeCarousel('next')}
                  aria-label="التمرير لليسار"
                  className="touch-press w-8 h-8 rounded-full bg-[#1A0305] hover:bg-[#D90D0D] border border-white/15 hover:border-[#FF4B4B] text-white text-xs font-black flex items-center justify-center cursor-pointer transition-colors"
                >
                  ←
                </button>
              </div>
            </div>

            <div className="relative w-full min-w-0">
              <div
                ref={carouselRef}
                onScroll={updateScrollProgress}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUpOrLeave}
                onMouseLeave={handleMouseUpOrLeave}
                className="flex flex-row items-stretch gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar overscroll-x-contain px-1 py-1.5 select-none cursor-grab active:cursor-grabbing"
                dir="rtl"
              >
                {quickActions.map((item) => {
                  const badgeStyle =
                    item.badgeTone === 'success'
                      ? 'bg-emerald-950/90 border-emerald-400/45 text-emerald-200'
                      : 'bg-[#D90D0D]/25 border-[#FF4B4B]/45 text-[#FFD6D6]';

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (dragStateRef.current.moved) {
                          dragStateRef.current.moved = false;
                          return;
                        }
                        item.onClick();
                      }}
                      className={`group touch-press snap-start shrink-0 w-[144px] sm:w-[158px] rounded-2xl p-4 flex flex-col justify-between gap-3.5 text-right border transition-all duration-200 cursor-pointer ${
                        item.featured
                          ? 'bg-gradient-to-br from-[#3A0509] via-[#220306] to-[#130203] border-[#FF4B4B]/60 shadow-[0_10px_28px_rgba(217,13,13,0.32)] hover:border-white hover:-translate-y-0.5'
                          : 'bg-[#170305]/95 border-white/12 hover:bg-[#260408] hover:border-[#FF4B4B]/55 hover:-translate-y-0.5 shadow-[0_6px_18px_rgba(0,0,0,0.45)]'
                      }`}
                    >
                      {/* Top row: Icon container + optional semantic pill badge */}
                      <div className="flex items-start justify-between gap-2 w-full">
                        <span
                          className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                            item.featured
                              ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_4px_14px_rgba(255,75,75,0.45)]'
                              : 'bg-[#2A0306] border border-[#FF4B4B]/30 text-[#FF4B4B] group-hover:bg-[#F4F0F0] group-hover:text-[#8A0A0A] group-hover:border-transparent'
                          }`}
                        >
                          {item.icon}
                        </span>

                        {item.badge !== undefined && item.badge !== null && (
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-black leading-tight ${badgeStyle}`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>

                      {/* Bottom row: Clean 8pt typography rhythm + action chevron */}
                      <div className="space-y-0.5 w-full">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm sm:text-[15px] font-black text-white truncate">
                            {item.label}
                          </span>
                          <span className="text-xs font-black text-[#E8D6D6]/50 group-hover:text-white group-hover:-translate-x-0.5 transition-all">
                            ←
                          </span>
                        </div>
                        <p className="text-[11px] font-bold text-[#E8D6D6]/70 truncate">
                          {item.sublabel}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Clean Pagination Dots Indicator */}
            <div className="flex items-center justify-center gap-1.5 pt-0.5" aria-hidden="true">
              {[0, 1, 2].map((dotIdx) => {
                const activeIdx = scrollProgress < 0.33 ? 0 : scrollProgress < 0.72 ? 1 : 2;
                const isActive = dotIdx === activeIdx;
                return (
                  <span
                    key={dotIdx}
                    className={`h-1.5 rounded-full transition-all duration-200 ${
                      isActive ? 'w-6 bg-[#FF4B4B] shadow-[0_0_8px_#FF4B4B]' : 'w-1.5 bg-[#E8D6D6]/25'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 2: ABOUT (Alternating Glow Top-Left + Glossy 3D Shield)
         ==================================================================== */}
      <section className="relative rounded-2xl red-glass-panel px-5 py-9 sm:px-10 sm:py-12 overflow-hidden animate-pop-spring" style={{ animationDelay: '80ms' }}>
        {/* Alternating Top-Left Radial Red Glow */}
        <div
          className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-[85px] opacity-55"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, #2A0306 55%, transparent 75%)' }}
        />

        {/* Glossy 3D Shield partly off-screen */}
        <div className="pointer-events-none absolute -bottom-6 -left-6 sm:-bottom-8 sm:-left-6 w-24 h-24 sm:w-36 sm:h-36 animate-float-reverse">
          <Glossy3DObject type="shield" blurred className="w-full h-full rotate-6" />
        </div>

        <div className="relative z-10 max-w-2xl mx-auto text-center space-y-6">
          <div className="space-y-2">
            <p className="text-sm sm:text-base font-medium text-[#E8D6D6]">
              {about.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              {about.titleStart}{' '}
              <span className="red-glow-underline">{about.titleHighlight}</span>
            </h2>
          </div>

          <ul className="space-y-4 text-right max-w-xl mx-auto pt-2">
            {about.bullets.map((bullet, idx) => (
              <SparkleBullet key={idx}>{bullet}</SparkleBullet>
            ))}
          </ul>
        </div>
      </section>

      {/* ====================================================================
          SECTION 3: GRADE SELECTION / CALL TO ACTION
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
