import React from 'react';
import { Question } from '../types';

/**
 * One numbered مذكرة question whose text carries several statements
 * (I / II / III ...), each with its own four choices and its own answer.
 * Stored on the question as `parts`; the combined key is "1|3" style.
 */
export const hasParts = (q?: Question | null): boolean =>
  Boolean(q && Array.isArray(q.parts) && q.parts.length > 0);

export const splitPartsAnswer = (value?: string): string[] => {
  const raw = (value || '').trim();
  if (!raw) return [];
  return raw.split('|').map((part) => part.trim());
};

const pickText = (optionText: string | undefined, pick: string | undefined): string => {
  if (pick === undefined || pick === '') return 'مفيش إجابة';
  if (pick === 'TIMEOUT') return 'الوقت خلص';
  if (!optionText) return 'مفيش إجابة';
  return optionText;
};

/** Human readable answer for review screens: (I) … • (II) … */
export const partsAnswerSummary = (q: Question, value?: string): string => {
  const picks = splitPartsAnswer(value);
  const parts = q.parts || [];
  return parts
    .map((part, i) => {
      const pick = picks[i];
      const optionText = pick !== undefined && pick !== 'TIMEOUT' ? part.options[Number(pick)] : undefined;
      return `(${part.label}) ${pickText(optionText, pick)}`;
    })
    .join('  •  ');
};

/** True when every statement of a multi-part question was answered correctly. */
export const isPartsAnswerCorrect = (q: Question, value?: string): boolean => {
  const picks = splitPartsAnswer(value);
  const parts = q.parts || [];
  if (picks.length !== parts.length) return false;
  return parts.every((part, i) => picks[i] === String(part.correctAnswer).trim());
};

interface QuestionPartsReadOnlyProps {
  question: Question;
  answer?: string;
  showKey?: boolean;
  compact?: boolean;
}

/**
 * Read-only rendering of a multi-part question for the bank viewer, the result
 * card and the mistakes list. The exam card has its own interactive version.
 */
export const QuestionPartsReadOnly: React.FC<QuestionPartsReadOnlyProps> = ({
  question,
  answer,
  showKey = true,
  compact = false,
}) => {
  const parts = question.parts || [];
  const picks = splitPartsAnswer(answer);
  const letters = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {parts.map((part, partIndex) => {
        const pick = picks[partIndex];
        return (
          <div key={`${part.label}-${partIndex}`} className="space-y-2">
            <div className="flex items-start gap-2">
              <span className="shrink-0 mt-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-[#D90D0D]/25 border border-[#FF4B4B]/45 px-1.5 text-[11px] font-black text-white tabular-nums">
                {part.label}
              </span>
              <p className="text-sm sm:text-base font-bold text-white leading-relaxed whitespace-pre-wrap">
                {part.text}
              </p>
            </div>
            <ul className={compact ? 'grid gap-1.5' : 'grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-2.5'}>
              {part.options.map((option, optionIndex) => {
                const isKey = showKey && String(optionIndex) === String(part.correctAnswer);
                const wasPicked = pick !== undefined && String(optionIndex) === String(pick);
                let cls = 'bg-[#0D0102]/60 border-white/10 text-[#E8D6D6]';
                if (isKey) cls = 'bg-emerald-950/60 border-emerald-400/50 text-emerald-200 font-black';
                else if (wasPicked) cls = 'bg-[#D90D0D]/20 border-[#FF4B4B]/50 text-white';
                return (
                  <li
                    key={optionIndex}
                    className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm font-bold ${cls}`}
                  >
                    <span className="shrink-0 opacity-80">{letters[optionIndex] || optionIndex + 1})</span>
                    <span>{option}</span>
                    {isKey && <span className="ms-auto shrink-0">✓</span>}
                    {!isKey && wasPicked && <span className="ms-auto shrink-0">✕</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
};
