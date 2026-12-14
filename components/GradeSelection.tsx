import React from 'react';
import { Grade } from '../types';
import TiltCard from './TiltCard';
import Glossy3DObject from './Glossy3DObject';

interface GradeSelectionProps {
  onSelect: (grade: Grade) => void;
  availableGrades: Grade[];
  onOpenInfo?: () => void;
  totalBankCount?: number;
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

const FEATURE_TILES: { label: string; icon: React.ReactNode }[] = [
  {
    label: 'تصحيح فوري',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7 sm:w-8 sm:h-8">
        <path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z" />
      </svg>
    ),
  },
  {
    label: 'مؤقت ذكي',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7 sm:w-8 sm:h-8">
        <path d="M9 2h6v2H9V2zm3 4a8 8 0 100 16 8 8 0 000-16zm1 4v4.41l3.3 1.9-1 1.73L11 15.5V10h2z" />
      </svg>
    ),
  },
  {
    label: 'أسئلة متجددة',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7 sm:w-8 sm:h-8">
        <path d="M4 4h6v6H4V4zm10 0h6v6h-6V4zM4 14h6v6H4v-6zm11 1h4v2h-4v-2zm0 3h4v2h-4v-2zm-1-4h6v6h-6v-6z" />
      </svg>
    ),
  },
  {
    label: 'شرح بالخطوات',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7 sm:w-8 sm:h-8">
        <path d="M9 21h6v-1.5H9V21zm3-19a7 7 0 00-4 12.74V17a1 1 0 001 1h6a1 1 0 001-1v-2.26A7 7 0 0012 2z" />
      </svg>
    ),
  },
  {
    label: 'امتحن أخطاءك',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7 sm:w-8 sm:h-8">
        <path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z" />
      </svg>
    ),
  },
  {
    label: 'ملخصات PDF',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7 sm:w-8 sm:h-8">
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zm1 7V3.5L18.5 7H15zm-7 4h8v2H8v-2zm0 4h5v2H8v-2z" />
      </svg>
    ),
  },
];

const GRADE_ITEMS: {
  grade: Grade;
  title: string;
  subtitle: string;
}[] = [
  { grade: '1', title: 'الصف الأول', subtitle: 'بنك أسئلة الفرقة الأولى' },
  { grade: '2', title: 'الصف الثاني 25/26', subtitle: '6 مواد كاملة • PDF • شرح فيديو' },
  { grade: '3', title: 'الصف الثالث', subtitle: 'بنك أسئلة الفرقة الثالثة' },
];

const GradeSelection: React.FC<GradeSelectionProps> = ({
  onSelect,
  availableGrades,
  onOpenInfo,
  totalBankCount = 0,
}) => {
  const isAvailable = (grade: Grade) => availableGrades.includes(grade);
  const primaryAvailableGrade = availableGrades[0] || '2';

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
          {/* Brand Logo Showcase */}
          <img
            src="/logo.jpg"
            alt="EXAM COMMUNITY"
            className="h-14 sm:h-20 w-auto rounded-2xl border border-[#FF4B4B]/30 shadow-[0_0_28px_rgba(217,13,13,0.45)] animate-float-slow"
          />

          {/* Creator Community Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-[#2A0306]/90 border border-[#FF4B4B]/35 text-xs font-bold text-[#E8D6D6] shadow-[0_0_20px_rgba(217,13,13,0.3)]">
            <span className="w-2 h-2 rounded-full bg-[#FF4B4B] shadow-[0_0_8px_#FF4B4B] animate-pulse" />
            <span>مجتمع طلاب الامتحان • +{totalBankCount || 700} سؤال تفاعلي</span>
          </div>

          {/* Two-level Headline */}
          <div className="space-y-2 sm:space-y-3">
            <p className="text-sm sm:text-lg font-medium text-[#E8D6D6] tracking-tight">
              منصة المحاكاة الذكية لطلاب التجارة
            </p>
            <h1 className="text-3xl sm:text-5xl md:text-6xl font-black text-white leading-tight tracking-tight">
              اختبر نفسك{' '}
              <span className="red-glow-underline">وقفل الامتحان</span>
            </h1>
          </div>

          <p className="text-sm sm:text-base text-[#E8D6D6] leading-relaxed max-w-lg font-medium">
            تجربة امتحان حقيقية بأسئلة متجددة ومؤقت ذكي وتصحيح فوري، مصممة خصيصاً عشان تدخل لجنتك بأعلى ثقة.
          </p>

          {/* Off-white Main CTA Button */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto pt-1">
            <button
              type="button"
              onClick={() => onSelect(primaryAvailableGrade)}
              className="touch-press main-cta-btn shine-sweep shine-auto w-full sm:w-auto px-8 py-4 text-base sm:text-lg flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <span>ابدأ الامتحان الآن</span>
              <span>←</span>
            </button>
            {onOpenInfo && (
              <button
                type="button"
                onClick={onOpenInfo}
                className="touch-press w-full sm:w-auto px-6 py-4 rounded-2xl bg-[#2A0306]/80 hover:bg-[#6E0508]/60 border border-[#FF4B4B]/30 text-sm sm:text-base font-bold text-white transition-all cursor-pointer"
              >
                كيف تعمل المنصة؟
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
              عن منصة الامتحان
            </p>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              تدريب عملي{' '}
              <span className="red-glow-underline">قبل اللجنة</span>
            </h2>
          </div>

          <ul className="space-y-4 text-right max-w-xl mx-auto pt-2">
            <SparkleBullet>
              مصممة لطلاب الفرقة الثانية تجارة عشان تتدرب على شكل أسئلة الامتحان الفعلي خطوة بخطوة.
            </SparkleBullet>
            <SparkleBullet>
              كل محاولة بتعيد ترتيب الأسئلة والاختيارات عشوائياً عشان تقيس فهمك الحقيقي مش الحفظ.
            </SparkleBullet>
            <SparkleBullet>
              مراجعة شاملة لأخطائك مع إمكانية إعادة الامتحان على الأسئلة اللي غلطت فيها بس.
            </SparkleBullet>
            <SparkleBullet>
              ملخصات PDF وشروحات فيديو وحلول تفصيلية لمسائل المحاسبة الإدارية وتحليلات الأعمال.
            </SparkleBullet>
          </ul>
        </div>
      </section>

      {/* ====================================================================
          SECTION 3: FEATURES (Alternating Glow Top-Right + Off-White Square Tiles)
         ==================================================================== */}
      <section className="relative rounded-2xl red-glass-panel px-5 py-9 sm:px-10 sm:py-12 overflow-hidden animate-pop-spring" style={{ animationDelay: '140ms' }}>
        {/* Alternating Top-Right Radial Red Glow */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-[85px] opacity-55"
          style={{ background: 'radial-gradient(circle, #FF4B4B 0%, #6E0508 45%, transparent 75%)' }}
        />

        {/* Glossy 3D Target partly off-screen */}
        <div className="pointer-events-none absolute -top-7 -left-7 sm:-top-8 sm:-left-6 w-24 h-24 sm:w-32 sm:h-32 animate-float-slow">
          <Glossy3DObject type="target" blurred className="w-full h-full" />
        </div>

        <div className="relative z-10 max-w-2xl mx-auto text-center space-y-7">
          <div className="space-y-2">
            <p className="text-sm sm:text-base font-medium text-[#E8D6D6]">
              مميزات النظام الذكي
            </p>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-snug">
              كل أدوات{' '}
              <span className="red-glow-underline whitespace-nowrap">التفوق</span>
              <span className="hidden sm:inline"> في مكان واحد</span>
            </h2>
          </div>

          {/* Grid of Off-White Rounded Square Tiles (#F4F0F0 with #8A0A0A icon & short label) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-5">
            {FEATURE_TILES.map((tile, idx) => (
              <div
                key={idx}
                className="light-feature-tile touch-press p-5 sm:p-6 flex flex-col items-center justify-center gap-3 aspect-square sm:aspect-auto sm:min-h-[148px]"
              >
                <div className="text-[#8A0A0A]">{tile.icon}</div>
                <span className="text-sm sm:text-base font-black text-[#8A0A0A] text-center leading-tight">
                  {tile.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 4: CALL TO ACTION (Alternating Glow Top-Left + Glossy 3D Trophy)
         ==================================================================== */}
      <section className="relative rounded-2xl red-glass-panel holo-border px-5 py-9 sm:px-10 sm:py-12 overflow-hidden animate-pop-spring" style={{ animationDelay: '200ms' }}>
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
              جاهز للتحدي؟
            </p>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              اختر{' '}
              <span className="red-glow-underline">صفك الدراسي</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4 text-right">
            {GRADE_ITEMS.map((item) => {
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
              onClick={() => onSelect(primaryAvailableGrade)}
              className="touch-press main-cta-btn shine-sweep w-full sm:w-auto px-10 py-4 text-base sm:text-lg inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>دخول الصف الثاني 25/26</span>
              <span>←</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default GradeSelection;
