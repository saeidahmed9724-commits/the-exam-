import React from 'react';
import { Grade } from '../types';
import TiltCard from './TiltCard';

interface GradeSelectionProps {
  onSelect: (grade: Grade) => void;
  availableGrades: Grade[];
  onOpenInfo?: () => void;
  totalBankCount?: number;
}

const GRADE_META: {
  grade: Grade;
  num: string;
  title: string;
  subtitle: string;
  mobileSubtitle: string;
  tag: string;
  gradient: string;
}[] = [
  {
    grade: '1',
    num: '01',
    title: 'الصف الأول',
    subtitle: 'بنك أسئلة ومراجعات الفرقة الأولى',
    mobileSubtitle: 'الفرقة الأولى',
    tag: 'الفرقة الأولى',
    gradient: 'from-[#1E6DFF]/40 to-[#071B3D]/80',
  },
  {
    grade: '2',
    num: '02',
    title: 'الصف الثاني',
    subtitle: '6 مواد كاملة • اختيارات، صح وغلط، مقالي، PDF وشرح فيديو',
    mobileSubtitle: '6 مواد • PDF • شرح فيديو',
    tag: 'الفرقة الثانية',
    gradient: 'from-[#1E6DFF] via-[#2EA8FF] to-[#00C8FF]',
  },
  {
    grade: '3',
    num: '03',
    title: 'الصف الثالث',
    subtitle: 'بنك أسئلة ومراجعات الفرقة الثالثة',
    mobileSubtitle: 'الفرقة الثالثة',
    tag: 'الفرقة الثالثة',
    gradient: 'from-[#00C8FF]/40 to-[#071B3D]/80',
  },
];

const GradeSelection: React.FC<GradeSelectionProps> = ({
  onSelect,
  availableGrades,
  onOpenInfo,
  totalBankCount = 0,
}) => {
  const isAvailable = (grade: Grade) => availableGrades.includes(grade);

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-5 sm:gap-9 py-1 sm:py-4 px-1 sm:px-2 pb-safe">
      {/* HERO COMMAND DECK */}
      <section className="glass-panel holo-border rounded-3xl sm:rounded-[2.25rem] p-4 sm:p-7 md:p-10 relative overflow-hidden animate-pop-spring">
        {/* Background radial flare */}
        <div
          className="absolute -top-24 -left-24 w-60 sm:w-72 h-60 sm:h-72 rounded-full blur-[90px] opacity-35 pointer-events-none"
          style={{ background: 'radial-gradient(circle, #00C8FF 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-24 -right-24 w-60 sm:w-72 h-60 sm:h-72 rounded-full blur-[90px] opacity-30 pointer-events-none"
          style={{ background: 'radial-gradient(circle, #1E6DFF 0%, transparent 70%)' }}
        />

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-8 items-center">
          {/* Text & CTA Column */}
          <div className="md:col-span-8 text-right space-y-3 sm:space-y-5">
            {/* Mobile Compact Top Row: Live Pill + Mini Orbiting Core */}
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3 sm:px-4 py-1 sm:py-1.5 rounded-full bg-[#00C8FF]/10 border border-[#00C8FF]/35 text-[#63D6FF] text-[10px] sm:text-xs font-black tracking-wide shadow-[0_0_20px_rgba(0,200,255,0.2)]">
                <span className="relative flex h-2 w-2 sm:h-2.5 sm:w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00C8FF] opacity-80"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 sm:h-2.5 sm:w-2.5 bg-[#00C8FF]"></span>
                </span>
                <span>منصة الامتحان الذكية • الجيل الجديد</span>
              </div>

              {/* Mini Orbital Emblem visible ONLY on mobile */}
              <div className="md:hidden relative w-12 h-12 shrink-0 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border border-dashed border-[#00C8FF]/50 animate-orbit" />
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1E6DFF] to-[#00C8FF] flex items-center justify-center text-lg shadow-[0_0_16px_rgba(0,200,255,0.55)] animate-float-slow">
                  🎓
                </div>
              </div>
            </div>

            <h1 className="text-2xl sm:text-4xl md:text-5xl font-black leading-snug sm:leading-tight text-white">
              اختبر مستواك{' '}
              <span className="bg-gradient-to-l from-[#63D6FF] via-[#00C8FF] to-[#1E6DFF] bg-clip-text text-transparent animate-gradient-flow drop-shadow-[0_0_25px_rgba(0,200,255,0.35)]">
                بثقة واحترافية
              </span>
            </h1>

            <p className="text-[#C7D4F5] text-xs sm:text-sm md:text-base leading-relaxed max-w-2xl">
              محاكاة ذكية بأسئلة متجددة، مؤقت تفاعلي، تصحيح فوري بالخطوات، وإعادة امتحان أخطائك لحد ما تقفل الـ 100%.
            </p>

            {/* Feature Pills: clean wrap on mobile & desktop */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="shrink-0 px-3 py-1.5 rounded-xl bg-[#081A3A]/90 border border-[#2EA8FF]/30 text-[11px] sm:text-xs font-bold text-[#C7D4F5] flex items-center gap-1.5">
                <span className="text-[#00C8FF]">⚡</span> تصحيح فوري
              </span>
              <span className="shrink-0 px-3 py-1.5 rounded-xl bg-[#081A3A]/90 border border-[#2EA8FF]/30 text-[11px] sm:text-xs font-bold text-[#C7D4F5] flex items-center gap-1.5">
                <span className="text-[#00C8FF]">🎲</span> ترتيب عشوائي
              </span>
              {totalBankCount > 0 && (
                <span className="shrink-0 px-3 py-1.5 rounded-xl bg-[#1E6DFF]/20 border border-[#00C8FF]/40 text-[11px] sm:text-xs font-black text-white flex items-center gap-1.5">
                  <span className="text-[#63D6FF]">📚</span> +{totalBankCount} سؤال
                </span>
              )}
              {onOpenInfo && (
                <button
                  type="button"
                  onClick={onOpenInfo}
                  className="shrink-0 touch-press px-3 py-1.5 rounded-xl bg-[#00C8FF]/15 hover:bg-[#00C8FF]/25 border border-[#00C8FF]/45 text-[11px] sm:text-xs font-black text-[#63D6FF] transition-all cursor-pointer"
                >
                  💡 شرح المنصة
                </button>
              )}
            </div>
          </div>

          {/* Desktop Kinetic Orbital Emblem */}
          <div className="hidden md:flex md:col-span-4 items-center justify-center">
            <div className="relative w-52 h-52 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-dashed border-[#00C8FF]/35 animate-orbit" />
              <div className="absolute inset-3 rounded-full border-2 border-transparent border-t-[#00C8FF] border-l-[#1E6DFF] animate-orbit-reverse shadow-[0_0_25px_rgba(0,200,255,0.25)]" />
              <div className="absolute inset-6 rounded-full border border-[#63D6FF]/40 animate-pulse-ring" />

              <div className="relative w-32 h-32 rounded-3xl bg-gradient-to-br from-[#1E6DFF] to-[#00C8FF] p-[2px] shadow-[0_0_40px_rgba(0,200,255,0.45)] animate-float-slow">
                <div className="w-full h-full rounded-[22px] bg-[#030817]/90 flex flex-col items-center justify-center gap-1">
                  <span className="text-5xl drop-shadow-[0_0_12px_rgba(0,200,255,0.8)]">🎓</span>
                  <span className="text-[11px] font-black tracking-widest text-[#63D6FF]">THE EXAM</span>
                </div>
              </div>

              <div className="absolute -top-1 right-6 px-2.5 py-1 rounded-full bg-[#081A3A] border border-[#00C8FF]/50 text-[10px] font-black text-[#00C8FF] shadow-lg animate-float-reverse">
                100% تركيز
              </div>
              <div className="absolute bottom-1 left-2 px-2.5 py-1 rounded-full bg-[#081A3A] border border-[#1E6DFF]/60 text-[10px] font-black text-white shadow-lg animate-float-slow">
                🔥 تحدي الوقت
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION HEADER */}
      <div className="flex items-center justify-between px-1 sm:px-2 animate-pop-spring" style={{ animationDelay: '90ms' }}>
        <div className="flex items-center gap-2.5 sm:gap-3">
          <span className="w-1.5 h-8 sm:h-9 rounded-full bg-gradient-to-b from-[#00C8FF] to-[#1E6DFF] shadow-[0_0_12px_#00C8FF]" />
          <div className="space-y-0.5 sm:space-y-1">
            <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-white">اختر الصف الدراسي</h2>
            <p className="text-[11px] sm:text-xs text-[#C7D4F5]/85 font-bold">اضغط على صفك الدراسي للدخول إلى بنك المواد</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-black text-[#63D6FF] bg-[#081A3A]/85 border border-[#2EA8FF]/35 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full shrink-0">
          <span>✨</span>
          <span>متاح: الصف 2</span>
        </span>
      </div>

      {/* RESPONSIVE GRADE CARDS: Compact horizontal cards on mobile, 3-column Bento on desktop */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-5">
        {GRADE_META.map((item, idx) => {
          const unlocked = isAvailable(item.grade);
          return (
            <TiltCard
              key={item.grade}
              disabled={!unlocked}
              onClick={() => unlocked && onSelect(item.grade)}
              maxTilt={unlocked ? 9 : 0}
              style={{ animationDelay: `${140 + idx * 80}ms` }}
              className={`animate-pop-spring touch-press rounded-2xl sm:rounded-[1.85rem] p-4 sm:p-6 md:p-7 text-right flex flex-row md:flex-col items-center md:items-stretch justify-between gap-3.5 md:gap-0 md:min-h-[235px] overflow-hidden group ${
                unlocked
                  ? 'glass-card holo-border shine-sweep shine-auto cursor-pointer hover:shadow-[0_24px_50px_rgba(0,200,255,0.28)]'
                  : 'bg-[#081A3A]/40 border border-white/10 opacity-65 cursor-not-allowed'
              }`}
            >
              {!unlocked && <div className="scan-beam" />}

              {/* Giant watermark number (desktop) */}
              <span
                className={`hidden md:block absolute -bottom-5 -left-2 text-8xl font-black select-none pointer-events-none transition-transform duration-500 ${
                  unlocked
                    ? 'text-[#00C8FF]/10 group-hover:text-[#00C8FF]/20 group-hover:scale-110'
                    : 'text-white/[0.04]'
                }`}
              >
                {item.num}
              </span>

              {/* Icon Badge */}
              <div className="relative z-10 flex items-center md:items-start justify-between gap-3 shrink-0">
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-2xl flex items-center justify-center text-xl sm:text-2xl font-black shadow-lg transition-all duration-500 ${
                    unlocked
                      ? `bg-gradient-to-br ${item.gradient} text-white shadow-[0_0_25px_rgba(0,200,255,0.45)] group-hover:scale-110 group-hover:rotate-6`
                      : 'bg-[#071B3D]/90 border border-white/10 text-slate-400'
                  }`}
                >
                  {unlocked ? '🚀' : '🔒'}
                </div>

                {/* Desktop status pill */}
                <div
                  className={`hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black border ${
                    unlocked
                      ? 'bg-[#00C8FF]/15 text-[#63D6FF] border-[#00C8FF]/45 shadow-[0_0_12px_rgba(0,200,255,0.25)]'
                      : 'bg-[#FF4A70]/10 text-[#FF4A70] border-[#FF4A70]/30'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      unlocked
                        ? 'bg-[#00C8FF] shadow-[0_0_8px_#00C8FF]'
                        : 'bg-[#FF4A70]'
                    }`}
                  />
                  <span>{unlocked ? 'متاح الآن' : 'مغلق حالياً'}</span>
                </div>
              </div>

              {/* Middle Content */}
              <div className="relative z-10 flex-1 md:my-5 space-y-0.5 md:space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="hidden md:inline text-[11px] font-black uppercase tracking-wider text-[#00C8FF]/80">
                    {item.tag}
                  </span>
                  <h3 className="text-lg sm:text-xl md:text-2xl font-black text-white group-hover:text-[#63D6FF] transition-colors md:w-full">
                    {item.title}
                  </h3>
                  {/* Mobile inline status badge */}
                  <span
                    className={`md:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      unlocked
                        ? 'bg-[#00C8FF]/15 text-[#63D6FF] border-[#00C8FF]/45'
                        : 'bg-[#FF4A70]/10 text-[#FF4A70] border-[#FF4A70]/30'
                    }`}
                  >
                    {unlocked ? 'متاح الآن' : 'مغلق'}
                  </span>
                </div>
                <p className="md:hidden text-[11px] text-[#C7D4F5]/80 font-medium">
                  {item.mobileSubtitle}
                </p>
                <p className="hidden md:block text-sm text-[#C7D4F5]/85 leading-relaxed">
                  {item.subtitle}
                </p>
              </div>

              {/* Action Arrow */}
              <div className="relative z-10 md:pt-3 md:border-t md:border-white/10 flex items-center justify-between shrink-0">
                {unlocked ? (
                  <>
                    <span className="hidden md:inline text-xs font-black text-[#63D6FF] group-hover:text-white transition-colors">
                      ابدأ الاختيار الآن
                    </span>
                    <span className="w-9 h-9 md:w-8 md:h-8 rounded-xl bg-[#1E6DFF]/35 border border-[#00C8FF]/50 flex items-center justify-center text-white group-hover:bg-[#00C8FF] group-hover:text-[#030817] group-hover:-translate-x-1 transition-all duration-300 shadow-[0_0_12px_rgba(0,200,255,0.25)]">
                      ←
                    </span>
                  </>
                ) : (
                  <span className="hidden md:inline text-xs font-bold text-slate-400">سيتم فتحه قريباً</span>
                )}
              </div>
            </TiltCard>
          );
        })}
      </div>
    </div>
  );
};

export default GradeSelection;
