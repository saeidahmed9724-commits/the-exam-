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
  icon: string;
  highlight?: boolean;
  onClick: () => void;
}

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
      sublabel: `+${totalBankCount || 700} سؤال`,
      icon: '🎯',
      highlight: true,
      onClick: handleUniversalStart,
    },
    ...(onOpenQuizAnswers
      ? [
          {
            id: 'quizzes',
            label: 'الكويزات',
            sublabel: quizzesCount > 0 ? `${quizzesCount} كويز` : 'إجابات فورية',
            icon: '📝',
            onClick: onOpenQuizAnswers,
          },
        ]
      : []),
    ...(onOpenCalendar
      ? [
          {
            id: 'calendar',
            label: 'الكالندر',
            sublabel: upcomingEventsCount > 0 ? `${upcomingEventsCount} حدث قادم` : 'جدول المواعيد',
            icon: '📅',
            onClick: onOpenCalendar,
          },
        ]
      : []),
    ...(onOpenChallenge
      ? [
          {
            id: 'challenge',
            label: 'التحدي',
            sublabel: 'نافس أصحابك',
            icon: '⚔️',
            onClick: onOpenChallenge,
          },
        ]
      : []),
    ...(onOpenProfile
      ? [
          {
            id: 'profile',
            label: 'بروفايلي',
            sublabel: 'إحصائياتك',
            icon: '👤',
            onClick: onOpenProfile,
          },
        ]
      : []),
    ...(onOpenInfo
      ? [
          {
            id: 'info',
            label: 'عن المنصة',
            sublabel: 'دليل سريع',
            icon: 'ℹ️',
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
    const step = 180;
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
      <section className="relative rounded-2xl red-glass-panel holo-border px-5 py-10 sm:px-10 sm:py-14 text-center overflow-hidden animate-pop-spring">
        {/* Top-Right Radial Red Glow */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-[80px] opacity-60"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, #6E0508 45%, transparent 72%)' }}
        />

        {/* Glossy 3D Object (1 main object + depth blurred accent) */}
        <div className="pointer-events-none absolute -top-7 -left-7 sm:-top-8 sm:-left-6 w-24 h-24 sm:w-36 sm:h-36 animate-float-slow">
          <Glossy3DObject type="crown" className="w-full h-full -rotate-12" />
        </div>
        <div className="pointer-events-none hidden sm:block absolute -bottom-10 -right-10 w-32 h-32 animate-float-reverse">
          <Glossy3DObject type="star" blurred className="w-full h-full rotate-12" />
        </div>

        <div className="relative z-10 flex flex-col items-center max-w-3xl mx-auto space-y-5 sm:space-y-6">
          {/* Personalized Student Welcome Banner */}
          {studentName && (
            <div className="w-full max-w-xl bg-[#2A0306]/85 border border-[#FF4B4B]/40 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-[0_0_24px_rgba(217,13,13,0.3)]">
              <div className="flex items-center gap-2.5 min-w-0 text-right">
                <span className="w-9 h-9 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center font-black text-base shrink-0">
                  👋
                </span>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-black text-white truncate">
                    أهلاً يا {studentName}
                  </p>
                  {studentCommittee && (
                    <p className="text-[11px] font-bold text-[#E8D6D6]/80">
                      لجنة #{studentCommittee} • جاهز للتحدي؟
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onEditIdentity && (
                  <button
                    type="button"
                    onClick={onEditIdentity}
                    className="touch-press px-3 py-2 rounded-xl bg-[#0D0102]/80 border border-[#FF4B4B]/35 text-[#F4F0F0] hover:bg-[#D90D0D] text-xs font-black cursor-pointer transition-colors"
                    title="تعديل الاسم أو رقم اللجنة"
                  >
                    ✏️ تعديل البيانات
                  </button>
                )}
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="touch-press px-3.5 py-2 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] hover:bg-white text-xs font-black cursor-pointer shrink-0 shadow-[0_0_14px_rgba(255,75,75,0.4)]"
                  >
                    👤 بروفايلي وإحصائياتي
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Brand Logo Showcase */}
          <img
            src="/logo.jpg"
            alt="EXAM COMMUNITY"
            className="h-16 sm:h-24 w-auto rounded-2xl border border-[#FF4B4B]/30 shadow-[0_0_28px_rgba(217,13,13,0.45)] animate-float-slow"
          />

          {/* Horizontal Swipeable Quick-Access Icon Carousel */}
          <div className="w-full space-y-2.5 pt-1">
            <div className="flex items-center justify-between px-2">
              <span className="text-[11px] sm:text-xs font-black text-[#E8D6D6]/80 flex items-center gap-1.5">
                <span className="text-[#FF4B4B]">⇄</span>
                <span>اسحب بالعرض للوصول السريع</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => nudgeCarousel('prev')}
                  aria-label="التمرير لليمين"
                  className="w-7 h-7 rounded-xl bg-[#2A0306]/90 hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white text-xs font-black flex items-center justify-center cursor-pointer transition-colors"
                >
                  →
                </button>
                <button
                  type="button"
                  onClick={() => nudgeCarousel('next')}
                  aria-label="التمرير لليسار"
                  className="w-7 h-7 rounded-xl bg-[#2A0306]/90 hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white text-xs font-black flex items-center justify-center cursor-pointer transition-colors"
                >
                  ←
                </button>
              </div>
            </div>

            <div
              ref={carouselRef}
              onScroll={updateScrollProgress}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUpOrLeave}
              onMouseLeave={handleMouseUpOrLeave}
              className="flex flex-row items-stretch gap-3 sm:gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar overscroll-x-contain px-2 py-2 select-none cursor-grab active:cursor-grabbing"
              dir="rtl"
            >
              {quickActions.map((item) => (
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
                  className={`touch-press snap-center shrink-0 w-[124px] sm:w-[144px] rounded-2xl p-3.5 sm:p-4 flex flex-col items-center justify-center gap-2.5 text-center border transition-all cursor-pointer ${
                    item.highlight
                      ? 'bg-[#2A0306]/95 border-[#FF4B4B]/70 shadow-[0_0_24px_rgba(217,13,13,0.4)] hover:border-white'
                      : 'bg-[#170305]/90 border-[#FF4B4B]/25 hover:border-[#FF4B4B]/65 hover:bg-[#2A0306]/85'
                  }`}
                >
                  <span
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-2xl sm:text-3xl transition-transform ${
                      item.highlight
                        ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_20px_rgba(255,75,75,0.55)]'
                        : 'bg-[#F4F0F0]/95 text-[#8A0A0A] shadow-[0_6px_16px_rgba(217,13,13,0.3)]'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <div className="space-y-0.5 w-full">
                    <div className="text-sm sm:text-base font-black text-white truncate">
                      {item.label}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-bold text-[#E8D6D6]/75 truncate">
                      {item.sublabel}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Horizontal Swipe Progress Bar */}
            <div className="relative w-28 sm:w-36 h-1.5 mx-auto rounded-full bg-[#2A0306] overflow-hidden border border-[#FF4B4B]/20">
              <div
                className="absolute top-0 bottom-0 rounded-full bg-gradient-to-l from-[#FF4B4B] to-[#D90D0D] transition-all duration-150"
                style={{
                  width: '42%',
                  right: `${Math.round(scrollProgress * 58)}%`,
                }}
              />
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
