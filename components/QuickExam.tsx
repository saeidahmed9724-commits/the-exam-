import React, { useEffect, useRef, useState } from 'react';
import { ExamResult, Question, UserAnswer } from '../types';

interface Props {
  questions: Question[];
  onFinish: (result: ExamResult, answers: UserAnswer[]) => void;
  onExit: () => void;
  gradeTitle?: string;
}

const TOTAL_SECONDS = 180;

/**
 * Quick exam: 10 questions in 3 minutes.
 * Same rule as the main exam screen: answering moves you forward, there is no
 * going back to a question.
 */
export default function QuickExam({ questions, onFinish, onExit, gradeTitle }: Props) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [seconds, setSeconds] = useState(TOTAL_SECONDS);
  const started = useRef(Date.now());
  const answersRef = useRef(answers);
  const finished = useRef(false);
  const advanceTimer = useRef<number | null>(null);
  answersRef.current = answers;

  const submit = () => {
    if (finished.current) return;
    finished.current = true;
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    let correct = 0;
    const wrongQuestions: { question: Question; userAnswer: string }[] = [];
    questions.forEach((q) => {
      const ans = answersRef.current[q.id] || '';
      if (ans !== '' && ans === q.correctAnswer) correct += 1;
      else wrongQuestions.push({ question: q, userAnswer: ans });
    });
    const userAnswers: UserAnswer[] = questions.map((q) => ({
      questionId: q.id,
      answer: answersRef.current[q.id] || '',
    }));
    onFinish(
      {
        totalScore: correct,
        maxScore: questions.length,
        mcqScore: questions.filter(
          (q) => q.type === 'MCQ' && answersRef.current[q.id] === q.correctAnswer
        ).length,
        tfScore: questions.filter(
          (q) => q.type === 'TF' && answersRef.current[q.id] === q.correctAnswer
        ).length,
        essayScore: 0,
        isPassed: correct >= Math.ceil(questions.length / 2),
        durationSeconds: Math.min(
          TOTAL_SECONDS,
          Math.max(1, Math.ceil((Date.now() - started.current) / 1000))
        ),
        details: { correctCount: correct, wrongCount: wrongQuestions.length, wrongQuestions },
      },
      userAnswers
    );
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, TOTAL_SECONDS - Math.floor((Date.now() - started.current) / 1000));
      setSeconds(remaining);
      if (remaining === 0) submit();
    }, 250);
    return () => {
      window.clearInterval(timer);
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const q = questions[index];
  if (!q) {
    return (
      <div className="text-white p-6 text-center">
        الأسئلة غير متاحة حاليًا.
        <button type="button" onClick={onExit} className="underline mx-2">
          رجوع
        </button>
      </div>
    );
  }

  const optionList: [string, string][] =
    q.type === 'TF'
      ? [
          ['true', 'صح'],
          ['false', 'غلط'],
        ]
      : (q.options || []).map((opt, i) => [String(i), opt] as [string, string]);

  const pick = (value: string) => {
    if (finished.current) return;
    setAnswers((a) => ({ ...a, [q.id]: value }));
    if (index < questions.length - 1) {
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
      advanceTimer.current = window.setTimeout(() => setIndex((i) => i + 1), 220);
    }
  };

  const timeUp = seconds <= 30;

  return (
    <main dir="rtl" className="w-full max-w-2xl mx-auto px-2 sm:px-3 py-4 sm:py-5 text-white space-y-4 sm:space-y-5 pb-safe">
      <section className="red-glass-panel holo-border rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="font-black text-xl sm:text-2xl">⚡ امتحان سريع</h1>
            <p className="text-xs sm:text-sm text-[#E8D6D6]/80 font-bold">
              10 أسئلة · 3 دقائق{gradeTitle ? ` · ${gradeTitle}` : ''}
            </p>
          </div>
          <div className="text-left">
            <span
              className={`text-2xl sm:text-3xl font-black tabular-nums ${timeUp ? 'text-[#FF4B4B] animate-pulse' : 'text-white'}`}
              dir="ltr"
            >
              {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
            </span>
          </div>
        </div>
        <div className="h-2 rounded-full bg-[#0D0102] overflow-hidden border border-[#FF4B4B]/25">
          <div
            className="h-full bg-gradient-to-r from-[#D90D0D] to-[#FF4B4B] transition-all"
            style={{ width: `${(seconds / TOTAL_SECONDS) * 100}%` }}
          />
        </div>
      </section>

      <section className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-black text-[#FF8D8D]">
            سؤال {index + 1} من {questions.length}
          </p>
          <span className="text-[11px] font-bold text-[#E8D6D6]/70">
            {q.type === 'TF' ? 'صح وغلط' : 'اختيار من متعدد'}
          </span>
        </div>
        <h2 className="text-base sm:text-lg font-black leading-relaxed whitespace-pre-wrap">{q.text}</h2>
        <div className="grid gap-2">
          {optionList.map(([value, label]) => (
            <button
              type="button"
              key={value}
              onClick={() => pick(value)}
              className={`touch-press text-right rounded-xl p-3 border font-bold text-sm sm:text-base cursor-pointer transition-colors ${
                answers[q.id] === value
                  ? 'bg-[#D90D0D] border-[#FF7777] text-white'
                  : 'bg-[#0D0102] border-white/20 hover:border-[#FF4B4B]/60'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <div className="flex justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="touch-press rounded-xl px-4 py-3 border border-white/25 text-xs sm:text-sm font-bold cursor-pointer"
        >
          إنهاء بدون حفظ
        </button>
        <button
          type="button"
          onClick={submit}
          className="touch-press main-cta-btn rounded-xl px-6 py-3 font-black text-sm sm:text-base cursor-pointer"
        >
          {index < questions.length - 1 ? 'سلّم وخلّص ✓' : 'تسليم الامتحان ✓'}
        </button>
      </div>
    </main>
  );
}
