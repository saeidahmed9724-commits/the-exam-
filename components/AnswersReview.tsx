import React, { useEffect, useRef } from 'react';
import { Question } from '../types';
import { hasParts, splitPartsAnswer } from './QuestionParts';
import { CrossIcon, FlagIcon } from './ExamIcons';

interface AnswersReviewProps {
  questions: Question[];
  /** Question id -> the student's answer, for wrong questions only. */
  wrongById: Map<string, string>;
  filter: 'wrong' | 'all';
  focusId?: string;
  onFilter: (filter: 'wrong' | 'all') => void;
  onClose: () => void;
  reportedIds: string[];
  onReport: (question: Question) => void;
}

const LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];

/** Every option, with the key in green and a wrong pick in red. */
const Choices: React.FC<{ options: string[]; keyed: string; picked?: string }> = ({ options, keyed, picked }) => (
  <>
    {options.map((text, i) => {
      const isKey = String(i) === String(keyed);
      const isPick = picked === String(i);
      return (
        <div key={i} className="xb-opt" data-state={isKey ? 'good' : isPick ? 'bad' : 'dim'}>
          <span className="xb-bubble">{LETTERS[i] || i + 1}</span>
          <span>{text}</span>
          <span className="xb-tag">{isKey ? (isPick ? 'إجابتك صح' : 'الصح') : isPick ? 'إجابتك' : null}</span>
        </div>
      );
    })}
  </>
);

const Answer: React.FC<{ question: Question; isWrong: boolean; given?: string }> = ({ question, isWrong, given }) => {
  // A correct answer equals the key, so it needs no stored copy.
  const picked = isWrong ? given : question.correctAnswer;
  const missing = picked === 'TIMEOUT' ? 'انتهى الوقت' : !picked ? 'لم يتم الإجابة' : null;

  if (hasParts(question)) {
    const picks = splitPartsAnswer(picked);
    return (
      <>
        {missing && <p className="xb-tag xb-bad">{missing}</p>}
        {question.parts!.map((part, i) => (
          <React.Fragment key={i}>
            <p className="font-extrabold leading-relaxed">({part.label}) {part.text}</p>
            <Choices options={part.options} keyed={String(part.correctAnswer)} picked={picks[i]} />
          </React.Fragment>
        ))}
      </>
    );
  }

  if (question.type === 'ESSAY') {
    const model = question.modelAnswer || question.correctAnswer;
    return (
      <>
        {isWrong && <p className="xb-context"><b>إجابتك</b>{given || 'لم يتم الإجابة'}</p>}
        {model && <p className="xb-context"><b>الإجابة النموذجية</b>{model}</p>}
      </>
    );
  }

  return (
    <>
      {missing && <p className="xb-tag xb-bad">{missing}</p>}
      <Choices
        options={question.type === 'TF' ? ['صح', 'خطأ'] : question.options || []}
        keyed={question.type === 'TF' ? (question.correctAnswer === 'true' ? '0' : '1') : question.correctAnswer}
        picked={question.type === 'TF' ? (picked === 'true' ? '0' : picked === 'false' ? '1' : undefined) : picked}
      />
    </>
  );
};

const AnswersReview: React.FC<AnswersReviewProps> = ({
  questions, wrongById, filter, focusId, onFilter, onClose, reportedIds, onReport,
}) => {
  const focusRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    focusRef.current?.scrollIntoView({ block: 'start' });
  }, [focusId, filter]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const shown = questions
    .map((question, index) => ({ question, index }))
    .filter(({ question }) => filter === 'all' || wrongById.has(question.id));

  return (
    <div className="xb-overlay" onClick={onClose}>
      <div className="xb xb-panel" role="dialog" aria-modal="true" aria-label="مراجعة الإجابات" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <div className="xb-head">
          <div className="xb-bar">
            <h3 className="flex-1 text-lg font-black">مراجعة الإجابات</h3>
            <button ref={closeRef} type="button" className="xb-icon-btn" aria-label="إغلاق" onClick={onClose}>
              <CrossIcon />
            </button>
          </div>
          <div className="xb-tabs">
            <button type="button" aria-pressed={filter === 'wrong'} onClick={() => onFilter('wrong')}>الغلط ({wrongById.size})</button>
            <button type="button" aria-pressed={filter === 'all'} onClick={() => onFilter('all')}>الكل ({questions.length})</button>
          </div>
        </div>

        <div className="xb-list custom-scrollbar">
          {shown.length === 0 && <p className="text-center font-black py-12">ماشاء الله.. مفيش أي أخطاء!</p>}
          {shown.map(({ question, index }, row) => (
            <article key={`${question.id}-${index}`} className={row < 6 ? 'xb-item xb-stagger' : 'xb-item'} style={{ '--n': row } as React.CSSProperties} ref={question.id === focusId ? focusRef : undefined}>
              <p className="xb-muted">
                سؤال {index + 1} · <span className={wrongById.has(question.id) ? 'xb-bad' : 'xb-good'}>{wrongById.has(question.id) ? 'غلط' : 'صح'}</span>
              </p>
              {question.context && <p className="xb-context">{question.context}</p>}
              {question.text && <h4>{question.text}</h4>}
              <Answer question={question} isWrong={wrongById.has(question.id)} given={wrongById.get(question.id)} />
              {reportedIds.includes(question.id) ? (
                <span className="xb-link">وصلنا بلاغك عن السؤال ده</span>
              ) : (
                <button type="button" className="xb-link self-start" onClick={() => onReport(question)}>
                  <FlagIcon />
                  السؤال ده غلط؟
                </button>
              )}
            </article>
          ))}
        </div>

        <footer>
          <button type="button" className="xb-btn is-primary" onClick={onClose}>تمام، فهمت</button>
        </footer>
      </div>
    </div>
  );
};

export default AnswersReview;
