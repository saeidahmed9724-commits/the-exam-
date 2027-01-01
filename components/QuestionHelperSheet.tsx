import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { QuestionHelperMatch } from '../data/helperGuides';

export interface QuestionHelperSheetProps {
  open: boolean;
  match: QuestionHelperMatch | null;
  onClose: () => void;
}

/**
 * «أساعدك؟» — the panel that opens next to a question and explains what to
 * base the answer on. The exam clock is held by ExamPaper while it is open;
 * closing it hands the clock straight back.
 */
const QuestionHelperSheet: React.FC<QuestionHelperSheetProps> = ({ open, match, onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    // Keyboard-only students land on the close button, so Enter gets them back
    // to the question without hunting for it.
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 30);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  if (!open || !match) return null;

  const statement = (match.statement || '').replace(/[.\u2026\s]+$/g, '').trim();

  return createPortal(
    <div
      className="fixed inset-0 z-[150] bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in text-right"
      dir="rtl"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="question-helper-title"
        aria-describedby="question-helper-clock"
        className="w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] border border-white/15 bg-[#190507] shadow-2xl max-h-[90dvh] overflow-y-auto custom-scrollbar"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-white/[0.1] bg-[#190507]/97 px-4 pt-4 pb-3 sm:px-6 sm:pt-6 backdrop-blur-sm">
          <div className="space-y-1 min-w-0">
            <h2 id="question-helper-title" className="text-base sm:text-lg font-black text-white inline-flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-[#FF8D8D] shrink-0">
                <path d="M9 18h6" />
                <path d="M10 22h4" />
                <path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.4 1 2.3h6c0-.9.4-1.8 1-2.3A7 7 0 0 0 12 2Z" />
              </svg>
              <span>أساعدك؟</span>
            </h2>
            <p id="question-helper-clock" className="text-[11px] sm:text-xs font-bold text-[#FFE0E0]/90 inline-flex items-center gap-1.5">
              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="text-[#FF8D8D]">
                <rect x="6" y="4" width="4" height="16" rx="1.2" />
                <rect x="14" y="4" width="4" height="16" rx="1.2" />
              </svg>
              <span>الوقت واقف دلوقتي. أول ما تقفل، بيكمل من مكانه.</span>
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="إغلاق"
            onClick={onClose}
            className="touch-press shrink-0 w-9 h-9 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-white text-sm font-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
          >
            ✕
          </button>
        </div>

        <div className="px-4 py-4 sm:px-6 sm:py-5 space-y-4">
          {statement && (
            <p className="rounded-xl border border-[#FF4B4B]/25 bg-[#0D0102]/80 px-3 py-2 text-[11px] sm:text-xs font-bold leading-relaxed text-[#E8D6D6]">
              بتساعدك في: <span className="text-white">{statement}</span>
            </p>
          )}

          {match.guides.map((guide) => (
            <section
              key={guide.id}
              className="rounded-2xl border border-white/[0.12] bg-[#120204]/80 p-3.5 sm:p-4 space-y-3"
            >
              <h3 className="text-sm sm:text-base font-black text-[#FF8D8D]">{guide.title}</h3>

              {guide.intro && (
                <p className="text-xs sm:text-sm font-bold leading-relaxed text-[#F4E6E6]">{guide.intro}</p>
              )}
              {guide.lead && (
                <p className="text-xs sm:text-sm font-black leading-relaxed text-white">{guide.lead}</p>
              )}

              {guide.steps && (
              <ol className="space-y-3">
                {guide.steps.map((step, index) => (
                  <li key={step.question} className="space-y-1.5">
                    <div className="flex items-start gap-2">
                      <span className="shrink-0 mt-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/50 px-1.5 text-[11px] font-black text-white tabular-nums">
                        {index + 1}
                      </span>
                      <p className="text-xs sm:text-sm font-black text-white leading-relaxed">{step.question}</p>
                    </div>
                    <ul className="space-y-1.5 pr-8">
                      {step.branches.map((branch) => (
                        <li
                          key={branch.when}
                          className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-[13px] font-bold leading-relaxed text-[#E8D6D6]"
                        >
                          <span>{branch.when}</span>
                          <span aria-hidden="true" className="text-[#FF4B4B]">←</span>
                          <span className="rounded-md bg-[#F4F0F0] px-1.5 py-0.5 text-[11px] sm:text-xs font-black text-[#8A0A0A]">
                            {branch.result}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
              )}

              {guide.rows && (
                <ul className="space-y-1.5">
                  {guide.rows.map((row) => (
                    <li
                      key={row.when}
                      className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg border border-white/[0.08] bg-[#0D0102]/60 px-2.5 py-1.5"
                    >
                      <span className="text-[11px] sm:text-[13px] font-bold leading-relaxed text-[#E8D6D6]">{row.when}</span>
                      <span aria-hidden="true" className="text-[#FF4B4B] text-xs">←</span>
                      <span className="rounded-md bg-[#F4F0F0] px-1.5 py-0.5 text-[11px] sm:text-xs font-black text-[#8A0A0A]">
                        {row.result}
                      </span>
                    </li>
                  ))}
                </ul>
              )}


              {guide.note && (
                <p className="rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-[11px] sm:text-xs font-bold leading-relaxed text-[#D9C2C2]">
                  {guide.note}
                </p>
              )}
            </section>
          ))}

          <button
            type="button"
            onClick={onClose}
            className="touch-press w-full min-h-[48px] rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-sm font-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
          >
            تمام، هحاول لوحدي
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default QuestionHelperSheet;
