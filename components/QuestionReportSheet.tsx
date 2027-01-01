import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Question } from '../types';
import { REPORT_REASONS, ReportReason, sendQuestionReport } from '../services/questionReportService';

export interface QuestionReportSheetProps {
  open: boolean;
  /** The question being reported. Nothing renders without one. */
  question: Question | null;
  /** The exam section it came from, e.g. «أسئلة الصواب والخطأ». */
  sectionTitle?: string;
  /** Where the student reported from: mid-exam or the results page. */
  source?: 'exam' | 'results';
  onClose: () => void;
  /** Fired once the server actually took the report (not when it was only queued). */
  onReported?: (questionId: string) => void;
}

/**
 * «السؤال ده غلط؟» — the one report sheet, shared by the exam paper and the
 * results page so both send the exact same thing to the admin panel. Purely
 * additive: it never touches the student's answer, score or progress.
 */
const QuestionReportSheet: React.FC<QuestionReportSheetProps> = ({
  open,
  question,
  sectionTitle = '',
  source = 'exam',
  onClose,
  onReported,
}) => {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const questionId = question?.id || '';

  // Every time the sheet opens on a question it starts clean.
  useEffect(() => {
    if (!open) return;
    setReason(null);
    setNote('');
    setBusy(false);
    setSent(false);
    setError('');
  }, [open, questionId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !question) return null;

  const fromResults = source === 'results';
  const preview = (question.text || question.context || '').trim();

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    const result = await sendQuestionReport(question, sectionTitle, note, reason, source);
    setBusy(false);
    if (result.ok) {
      setSent(true);
      onReported?.(question.id);
      return;
    }
    setError(
      result.queued
        ? 'مقدرناش نوصل للسيرفر دلوقتي. البلاغ محفوظ على جهازك وهيتحاول يتبعت تاني.'
        : 'مقدرناش نبعت البلاغ، جرّب تاني.'
    );
  };

  // Portalled to <body>: a transformed/animated ancestor (the results card is
  // one) would otherwise make `fixed` resolve against that ancestor instead of
  // the screen, and the sheet would float in the middle of the page.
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
        aria-labelledby="question-report-title"
        className="w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] border border-white/15 bg-[#190507] p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 id="question-report-title" className="text-base sm:text-lg font-black text-white">
              السؤال ده غلط؟
            </h2>
            <p className="text-[11px] sm:text-xs text-[#D9C2C2]/80 font-bold">
              {fromResults
                ? 'إيه الغلط؟ (اختياري) — البلاغ بيوصل للإدارة ويساعدنا نصلّح السؤال.'
                : 'إيه الغلط؟ (اختياري) — البلاغ بيوصل للإدارة، والامتحان شغال زي ما هو.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="إغلاق"
            onClick={onClose}
            className="touch-press shrink-0 w-9 h-9 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-white text-sm font-black cursor-pointer"
          >
            ✕
          </button>
        </div>

        {fromResults && preview && (
          <p className="rounded-xl border border-[#FF4B4B]/20 bg-[#0D0102]/70 px-3 py-2 text-[11px] sm:text-xs font-bold leading-relaxed text-[#E8D6D6] line-clamp-3">
            {preview}
          </p>
        )}

        {sent ? (
          <div className="space-y-4">
            <p className="text-sm font-black text-emerald-300 inline-flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>
                {fromResults
                  ? 'وصلنا بلاغك، شكراً — هنراجع السؤال ونصلّحه'
                  : 'تم الإرسال، شكراً — كمل امتحانك عادي'}
              </span>
            </p>
            <button
              type="button"
              onClick={onClose}
              className="touch-press w-full min-h-[44px] rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-sm font-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
            >
              تمام
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="نوع الغلط">
              {REPORT_REASONS.map((option) => {
                const active = reason === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setReason(active ? null : option.id)}
                    className={`touch-press min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-black border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                      active
                        ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                        : 'bg-[#2A0306]/80 border-[#FF4B4B]/30 text-[#E8D6D6] hover:text-white'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-bold text-[#D9C2C2]/80">اكتب التفاصيل (اختياري)</span>
              <textarea
                autoFocus
                value={note}
                onChange={(event) => setNote(event.target.value.slice(0, 600))}
                rows={3}
                maxLength={600}
                placeholder="مثال: الاختيار (ب) هو الصح والإجابة المسجلة غلط..."
                className="w-full p-3 bg-[#0D0102] border border-[#FF4B4B]/30 text-white rounded-xl focus:outline-none focus:border-[#FF4B4B] placeholder:text-[#E8D6D6]/50 text-sm resize-none"
              />
            </label>

            {error && <p className="text-[11px] font-bold text-[#FF8D8D]">{error}</p>}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void submit()}
                className="touch-press flex-1 min-h-[44px] rounded-xl bg-[#D90D0D] hover:bg-[#FF4B4B] disabled:opacity-60 text-white text-sm font-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
              >
                {busy ? 'بيتبعت...' : 'إرسال البلاغ'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="touch-press min-h-[44px] px-4 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/25 text-[#E8D6D6] text-sm font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
};

export default QuestionReportSheet;
