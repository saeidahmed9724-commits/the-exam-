import React, { useState } from 'react';
import { PublicSubjectMistakeItem } from '../services/adaptiveMistakesService';

interface SubjectCommonMistakesProps {
  items: PublicSubjectMistakeItem[];
  loading: boolean;
  variant: 'preview' | 'full';
  subjectTitle: string;
  onOpenFullTab?: () => void;
  onBackToSetup?: () => void;
}

const TYPE_LABEL: Record<string, string> = {
  MCQ: 'اختيارات',
  TF: 'صح وغلط',
  ESSAY: 'مقالي',
};

function getAnswerDisplay(item: PublicSubjectMistakeItem): string | null {
  if (!item.correctAnswer) return null;
  if (item.type === 'TF') {
    return item.correctAnswer === 'true' ? 'صح' : 'خطأ';
  }
  if (item.type === 'MCQ' && Array.isArray(item.options)) {
    const idx = Number(item.correctAnswer);
    if (Number.isInteger(idx) && idx >= 0 && idx < item.options.length) {
      return item.options[idx];
    }
  }
  return item.correctAnswer;
}

/**
 * Displays site-wide most-missed questions for the active subject,
 * either as a 5-item scroll preview or the full sorted tab view.
 */
const SubjectCommonMistakes: React.FC<SubjectCommonMistakesProps> = ({
  items,
  loading,
  variant,
  subjectTitle,
  onOpenFullTab,
  onBackToSetup,
}) => {
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const displayed = variant === 'preview' ? items.slice(0, 5) : items;

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      className="red-glass-panel rounded-2xl p-4 sm:p-6 space-y-4 animate-pop-spring"
      aria-label={
        variant === 'preview'
          ? 'أكتر 5 أسئلة الناس بتغلط فيها'
          : 'أكتر الأسئلة اللي الناس بتغلط فيها'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#FF4B4B]/20 pb-3">
        <div className="text-right space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-[#D90D0D]/30 border border-[#FF4B4B]/50 text-[11px] font-black text-white">
              إحصائية كل الطلاب
            </span>
            {items.length > 0 && (
              <span className="text-[11px] font-bold text-[#E8D6D6]/80 tabular-nums">
                ({items.length} سؤال)
              </span>
            )}
          </div>
          <h3 className="text-base sm:text-xl font-black text-white">
            {variant === 'preview'
              ? 'أكتر 5 أسئلة الناس بتغلط فيها'
              : `أكتر الأسئلة اللي الناس بتغلط فيها — ${subjectTitle}`}
          </h3>
          <p className="text-[11px] sm:text-xs text-[#E8D6D6]/75">
            مرتبة من الأكثر غلطًا للأقل غلطًا بين جميع الطلاب علشان تركز عليها قبل الامتحان
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {variant === 'preview' && onOpenFullTab && items.length > 0 && (
            <button
              type="button"
              onClick={onOpenFullTab}
              className="touch-press px-3.5 py-2 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer hover:opacity-90 transition-opacity"
            >
              عرض الكل ({items.length}) ←
            </button>
          )}
          {variant === 'full' && onBackToSetup && (
            <button
              type="button"
              onClick={onBackToSetup}
              className="touch-press px-3.5 py-2 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-white text-xs font-black cursor-pointer hover:bg-[#D90D0D] transition-colors"
            >
              ← رجوع لإعداد الامتحان
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs font-bold text-[#E8D6D6]/75">
          جاري تحميل أكتر الأسئلة خطأً...
        </div>
      ) : displayed.length === 0 ? (
        <div className="p-6 rounded-xl bg-[#0D0102]/55 border border-[#FF4B4B]/15 text-center space-y-1.5">
          <div className="text-sm font-black text-white">لا توجد أخطاء مسجلة في المادة دي بعد</div>
          <p className="text-xs text-[#E8D6D6]/70">
            أول ما الطلاب يمتحنوا المادة، هتظهر هنا أكتر الأسئلة اللي بيغلطوا فيها مرتبة من الأكثر للأقل.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {displayed.map((item, idx) => {
            const answerText = getAnswerDisplay(item);
            const isRevealed = Boolean(revealedIds[item.questionId]);
            return (
              <article
                key={item.questionId}
                className="p-3.5 sm:p-4 rounded-2xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 space-y-2.5 text-right"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/45 text-[11px] font-black text-white tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-[10px] font-bold text-[#E8D6D6]/85">
                      {TYPE_LABEL[item.type] || item.type}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-black tabular-nums">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#3D060B] border border-[#FF4B4B]/45 text-[#FF8D8D]">
                      {item.totalWrong} غلط ({item.studentsWrong} طالب)
                    </span>
                    <span className="text-[#E8D6D6]/80">{item.errorRatePct}%</span>
                  </div>
                </div>

                <p className="text-xs sm:text-sm font-bold text-white leading-relaxed whitespace-pre-wrap">
                  {item.text}
                </p>

                {answerText && (
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleReveal(item.questionId)}
                      className="touch-press px-3 py-1.5 rounded-xl bg-[#2A0306] hover:bg-[#6E0508] border border-[#FF4B4B]/35 text-[11px] font-black text-[#E8D6D6] hover:text-white cursor-pointer transition-colors"
                    >
                      {isRevealed ? 'إخفاء الإجابة الصح' : 'اعرض الإجابة الصح'}
                    </button>
                    {isRevealed && (
                      <span className="px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-400/40 text-xs font-black text-emerald-300">
                        الإجابة: {answerText}
                      </span>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default SubjectCommonMistakes;
