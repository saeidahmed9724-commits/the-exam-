import React from 'react';
import { Subject } from '../types';
import TiltCard from './TiltCard';

interface SubjectSelectionProps {
  onSelect: (subject: Subject) => void;
  onBack: () => void;
  subjectCounts?: Partial<Record<Subject, number>>;
}

const SUBJECT_CARDS: {
  id: Subject;
  title: string;
  desc: string;
  icon: string;
  badge: string;
  iconBg: string;
}[] = [
  {
    id: 'PRODUCTION_OPERATIONS',
    title: 'إدارة الإنتاج والعمليات',
    desc: 'العمليات الإنتاجية، الجودة، تخطيط الطاقة، ومسائل التطبيقات',
    icon: '⚙️',
    badge: 'أسئلة + PDF',
    iconBg: 'from-[#1E6DFF] to-[#00C8FF]',
  },
  {
    id: 'ENGLISH',
    title: 'اللغة الانجليزية',
    desc: 'اختيارات، صح وغلط، ترجمة، وملخص PDF شامل للمنهج',
    icon: '📘',
    badge: 'ترجمة + PDF',
    iconBg: 'from-[#00C8FF] to-[#10B981]',
  },
  {
    id: 'FINANCIAL_ACCOUNTING',
    title: 'مبادئ المحاسبة الإدارية',
    desc: 'نقطة التعادل، الموازنات، التكاليف التفاضلية، وشرح حل بالخطوات',
    icon: '📕',
    badge: 'حل + فيديو',
    iconBg: 'from-[#FF4A70] to-[#1E6DFF]',
  },
  {
    id: 'BUSINESS_ANALYTICS',
    title: 'تحليلات الأعمال',
    desc: 'مصفوفة ماكنزي وهوفر، التحليل الاستراتيجي، وشرح فيديو',
    icon: '📊',
    badge: 'فيديو + PDF',
    iconBg: 'from-[#2EA8FF] to-[#1E6DFF]',
  },
  {
    id: 'MIS',
    title: 'نظم المعلومات الإدارية',
    desc: 'بنك أسئلة نظم المعلومات الإدارية والتطبيقات الحديثة',
    icon: '🖥️',
    badge: 'بنك أسئلة',
    iconBg: 'from-[#00C8FF] to-[#2EA8FF]',
  },
  {
    id: 'FINANCIAL_MANAGEMENT',
    title: 'مبادئ الإدارة المالية',
    desc: 'القوائم المالية، التحليل المالي، وإدارة رأس المال',
    icon: '💰',
    badge: 'بنك أسئلة',
    iconBg: 'from-[#1E6DFF] to-[#63D6FF]',
  },
];

const SubjectSelection: React.FC<SubjectSelectionProps> = ({
  onSelect,
  onBack,
  subjectCounts = {},
}) => {
  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-4 sm:gap-7 py-1 sm:py-3 px-1 sm:px-2 pb-safe">
      {/* Top Navigation & Title Header */}
      <div className="glass-panel rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 flex items-center justify-between gap-3 animate-pop-spring">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="touch-press group flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl bg-[#081A3A] hover:bg-[#1E6DFF]/25 border border-[#2EA8FF]/35 hover:border-[#00C8FF] text-[#C7D4F5] hover:text-white transition-all cursor-pointer shrink-0"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="group-hover:translate-x-1 transition-transform"
            >
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            <span className="text-xs sm:text-sm font-black">الصفوف</span>
          </button>

          <div className="text-right min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] sm:text-[11px] font-black text-[#00C8FF] bg-[#00C8FF]/10 border border-[#00C8FF]/30 px-2 py-0.5 rounded-full">
                الصف الثاني
              </span>
              <span className="text-[10px] sm:text-xs text-[#C7D4F5]/75 font-bold">6 مواد متاحة</span>
            </div>
            <h2 className="text-lg sm:text-2xl md:text-3xl font-black text-white mt-0.5 sm:mt-1 truncate">
              اختر المادة الدراسية
            </h2>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#030817]/70 border border-[#2EA8FF]/25 text-xs font-bold text-[#63D6FF] shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#00C8FF] animate-pulse" />
          <span>اختر المادة لفتح غرفة التحكم والامتحانات</span>
        </div>
      </div>

      {/* 2-Column Mobile / 3-Column Desktop Bento Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
        {SUBJECT_CARDS.map((subj, idx) => {
          const count = subjectCounts[subj.id];
          return (
            <TiltCard
              key={subj.id}
              onClick={() => onSelect(subj.id)}
              maxTilt={9}
              style={{ animationDelay: `${60 + idx * 65}ms` }}
              className="animate-pop-spring touch-press glass-card glass-card-hover shine-sweep rounded-2xl sm:rounded-[1.75rem] p-3.5 sm:p-6 text-right flex flex-col justify-between min-h-[154px] sm:min-h-[210px] cursor-pointer group overflow-hidden"
            >
              {/* Subtle glowing corner orb */}
              <div
                className="absolute -top-10 -left-10 w-24 sm:w-28 h-24 sm:h-28 rounded-full blur-2xl opacity-20 group-hover:opacity-45 transition-opacity duration-500 pointer-events-none"
                style={{ background: 'radial-gradient(circle, #00C8FF, transparent)' }}
              />

              {/* Top row: Floating Icon + Badge */}
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div
                  className={`w-10 h-10 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-gradient-to-br ${subj.iconBg} flex items-center justify-center text-xl sm:text-3xl shadow-[0_0_20px_rgba(30,109,255,0.4)] group-hover:scale-110 group-hover:-rotate-6 transition-all duration-500 shrink-0`}
                >
                  {subj.icon}
                </div>

                <div className="flex flex-col items-end gap-1">
                  <span className="px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black bg-[#030817]/80 border border-[#2EA8FF]/35 text-[#63D6FF] whitespace-nowrap">
                    {subj.badge}
                  </span>
                  {typeof count === 'number' && count > 0 && (
                    <span className="text-[10px] sm:text-[11px] font-black text-[#C7D4F5]/90">
                      {count} سؤال
                    </span>
                  )}
                </div>
              </div>

              {/* Middle: Title & Description */}
              <div className="relative z-10 my-2.5 sm:my-4 space-y-1">
                <h3 className="text-sm sm:text-xl font-black text-white group-hover:text-[#63D6FF] transition-colors leading-snug">
                  {subj.title}
                </h3>
                <p className="hidden sm:block text-xs text-[#C7D4F5]/80 leading-relaxed line-clamp-2">
                  {subj.desc}
                </p>
              </div>

              {/* Bottom CTA */}
              <div className="relative z-10 pt-2 sm:pt-3 border-t border-white/10 flex items-center justify-between">
                <span className="text-[11px] sm:text-xs font-black text-[#00C8FF] group-hover:text-white transition-colors">
                  دخول المادة
                </span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-[#1E6DFF]/25 border border-[#00C8FF]/35 flex items-center justify-center text-xs sm:text-sm text-white group-hover:bg-[#00C8FF] group-hover:text-[#030817] group-hover:-translate-x-1 transition-all duration-300">
                  ←
                </span>
              </div>
            </TiltCard>
          );
        })}
      </div>
    </div>
  );
};

export default SubjectSelection;
