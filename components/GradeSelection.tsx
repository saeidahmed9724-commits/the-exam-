import React from 'react';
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
  studentName?: string;
  studentCommittee?: string;
  totalBankCount?: number;
  siteSettings?: SiteSettings;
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
  const { hero, about, gradesSection } = siteSettings;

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

        <div className="relative z-10 flex flex-col items-center max-w-2xl mx-auto space-y-5 sm:space-y-6">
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
            className="h-14 sm:h-20 w-auto rounded-2xl border border-[#FF4B4B]/30 shadow-[0_0_28px_rgba(217,13,13,0.45)] animate-float-slow"
          />

          {/* Creator Community Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-[#2A0306]/90 border border-[#FF4B4B]/35 text-xs font-bold text-[#E8D6D6] shadow-[0_0_20px_rgba(217,13,13,0.3)]">
            <span className="w-2 h-2 rounded-full bg-[#FF4B4B] shadow-[0_0_8px_#FF4B4B] animate-pulse" />
            <span>{hero.badgePrefix} • +{totalBankCount || 700} سؤال تفاعلي</span>
          </div>

          {/* Two-level Headline */}
          <div className="space-y-2 sm:space-y-3">
            <p className="text-sm sm:text-lg font-medium text-[#E8D6D6] tracking-tight">
              {hero.eyebrow}
            </p>
            <h1 className="text-3xl sm:text-5xl md:text-6xl font-black text-white leading-tight tracking-tight">
              {hero.titleStart}{' '}
              <span className="red-glow-underline">{hero.titleHighlight}</span>
            </h1>
          </div>

          <p className="text-sm sm:text-base text-[#E8D6D6] leading-relaxed max-w-lg font-medium">
            {hero.description}
          </p>

          {/* Off-white Main CTA Button + Secondary Feature Buttons */}
          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 w-full sm:w-auto pt-1">
            <button
              type="button"
              onClick={handleUniversalStart}
              className="touch-press main-cta-btn shine-sweep shine-auto w-full sm:w-auto px-8 py-4 text-base sm:text-lg flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <span>{hero.primaryBtn}</span>
              <span>←</span>
            </button>
            {onOpenQuizAnswers && (
              <button
                type="button"
                onClick={onOpenQuizAnswers}
                className="touch-press w-full sm:w-auto px-6 py-4 rounded-2xl bg-[#2A0306]/90 hover:bg-[#D90D0D]/45 border border-[#FF4B4B]/50 text-sm sm:text-base font-black text-white shadow-[0_0_20px_rgba(217,13,13,0.25)] transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>📝</span>
                <span>إجابات الكويزات</span>
              </button>
            )}
            {onOpenChallenge && (
              <button
                type="button"
                onClick={onOpenChallenge}
                className="touch-press w-full sm:w-auto px-6 py-4 rounded-2xl bg-[#D90D0D]/30 hover:bg-[#D90D0D]/55 border border-[#FF4B4B]/55 text-sm sm:text-base font-black text-white shadow-[0_0_20px_rgba(217,13,13,0.3)] transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>⚔️</span>
                <span>تحدي الأصدقاء</span>
              </button>
            )}
            {onOpenInfo && (
              <button
                type="button"
                onClick={onOpenInfo}
                className="touch-press w-full sm:w-auto px-6 py-4 rounded-2xl bg-[#2A0306]/80 hover:bg-[#6E0508]/60 border border-[#FF4B4B]/30 text-sm sm:text-base font-bold text-white transition-all cursor-pointer"
              >
                {hero.secondaryBtn}
              </button>
            )}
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
