import React, { useEffect, useState, useRef } from 'react';
import { Question, UserAnswer } from '../types';
import { isModalOpen, isTextEntry, useDesktopKeyboard } from '../utils/keyboard';
import { findMicroeconomicsExplanation } from '../data/microeconomicsExplanations';
import { REPORT_REASONS, ReportReason, sendQuestionReport } from '../services/questionReportService';
import { hasParts, isPartsAnswerCorrect } from './QuestionParts';
import { useMagneticButton } from '../utils/motion';

interface ExamPaperProps {
  questions: Question[];
  currentSectionTitle: string;
  answers: UserAnswer[];
  onAnswer: (questionId: string, value: string) => void;
  onNext: () => void;
  onExit: () => void;
  isLastSection: boolean;
  totalQuestionsCount: number;
  timerSeconds: number; // New prop for configurable timer
  blindMode?: boolean;
}

// Visual State Machine Phases
type ViewState = 'enter' | 'idle' | 'feedback' | 'exit' | 'gap';

const ExamPaper: React.FC<ExamPaperProps> = ({ 
  questions, currentSectionTitle, answers, onAnswer, onNext, onExit, isLastSection, totalQuestionsCount, timerSeconds, blindMode = false
}) => {
  // Local state
  const [localIndex, setLocalIndex] = useState(0);
  const [viewState, setViewState] = useState<ViewState>('enter');
  const [showExplanation, setShowExplanation] = useState(false);
  const explanationContinueRef = useRef<HTMLButtonElement>(null);
  const nextBtnMagnetic = useMagneticButton<HTMLButtonElement>(4);
  const [showSolutionModal, setShowSolutionModal] = useState<boolean>(false);
  const [showSolutionModal16, setShowSolutionModal16] = useState<boolean>(false);
  const [showSolutionModal18, setShowSolutionModal18] = useState<boolean>(false);
  const [showSolutionModal19, setShowSolutionModal19] = useState<boolean>(false);
  const [showSolutionModal20, setShowSolutionModal20] = useState<boolean>(false);
  const [showSolutionModal21, setShowSolutionModal21] = useState<boolean>(false);
  const [showSolutionModal22, setShowSolutionModal22] = useState<boolean>(false);
  const [showSolutionModal23, setShowSolutionModal23] = useState<boolean>(false);
  const [showSolutionModal24, setShowSolutionModal24] = useState<boolean>(false);
  const [showSolutionModal25, setShowSolutionModal25] = useState<boolean>(false);
  const [showSolutionModal26, setShowSolutionModal26] = useState<boolean>(false);
  const [showSolutionModal27, setShowSolutionModal27] = useState<boolean>(false);
  const [showSolutionModal31, setShowSolutionModal31] = useState<boolean>(false);
  const [showSolutionModal33, setShowSolutionModal33] = useState<boolean>(false);
  const [showSolutionModal34, setShowSolutionModal34] = useState<boolean>(false);
  const [showSolutionModal42, setShowSolutionModal42] = useState<boolean>(false);
  const [showSolutionModal43, setShowSolutionModal43] = useState<boolean>(false);
  const [showSolutionModal44, setShowSolutionModal44] = useState<boolean>(false);
  const [showSolutionModal57, setShowSolutionModal57] = useState<boolean>(false);
  
  // Timer State
  const [timeLeft, setTimeLeft] = useState(timerSeconds);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [streak, setStreak] = useState(0);

  // Multi-statement questions (one numbered مذكرة question with statements
  // I / II / III, each with its own choices): the picks live here until the
  // student confirms, then they are committed as one answer "1|3".
  const [partPicks, setPartPicks] = useState<Record<number, string>>({});

  // «السؤال ده غلط؟» sheet. Purely additive: it never touches the answer,
  // the progress or the order of questions, and the clock waits while it is open.
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason | null>(null);
  const [reportNote, setReportNote] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportedQuestionIds, setReportedQuestionIds] = useState<string[]>([]);
  
  // Locks
  const isAnsweredRef = useRef(false);
  const isAdvancingRef = useRef(false);
  const armedQuestionKeyRef = useRef('');
  // Pending auto-advance after an answer (Enter can skip the pause).
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transitionTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTransitionTimers = () => {
    transitionTimersRef.current.forEach((id) => clearTimeout(id));
    transitionTimersRef.current = [];
  };

  const scheduleTransition = (fn: () => void, delayMs: number) => {
    const id = setTimeout(() => {
      transitionTimersRef.current = transitionTimersRef.current.filter((item) => item !== id);
      fn();
    }, delayMs);
    transitionTimersRef.current.push(id);
  };

  const currentQuestionKey = `${currentSectionTitle}:${localIndex}:${questions[localIndex]?.id ?? ''}`;

  // A multi-statement question is still ONE question, but it carries two to four
  // statements with their own choices, so it gets the same clock per statement
  // instead of one clock for the whole card.
  const currentPartsCount = hasParts(questions[localIndex]) ? questions[localIndex].parts!.length : 1;
  const questionSeconds = timerSeconds > 0 ? timerSeconds * currentPartsCount : 0;

  // --- CRITICAL FIX: Keep track of the latest onNext function ---
  const onNextRef = useRef(onNext);
  useEffect(() => {
    onNextRef.current = onNext;
  }, [onNext]);

  // The clock length follows the current question (a multi-statement question
  // gets one clock per statement), so it must never be a reset trigger: a
  // parts-count change between two questions used to send the section back to
  // question 1, and the same questions kept coming back over and over.
  const questionSecondsRef = useRef(questionSeconds);
  useEffect(() => {
    questionSecondsRef.current = questionSeconds;
  }, [questionSeconds]);

  // Reset when the section (or the exam shown in it) changes — and only then.
  const firstQuestionId = questions[0]?.id ?? '';
  useEffect(() => {
    clearTransitionTimers();
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    armedQuestionKeyRef.current = '';
    isAnsweredRef.current = false;
    isAdvancingRef.current = false;
    setShowExplanation(false);
    setTimeLeft(questionSecondsRef.current > 0 ? questionSecondsRef.current : 0);
    setLocalIndex(0);
    setViewState('enter');
  }, [currentSectionTitle, firstQuestionId]);

  // 1. Reset Timer, Lock when Question Changes
  useEffect(() => {
    armedQuestionKeyRef.current = '';
    isAnsweredRef.current = false; // Unlock for new question
    isAdvancingRef.current = false;
    setShowExplanation(false);
    setReportOpen(false);
    setReportSent(false);
    setReportNote('');
    setReportReason(null);
    setReportError('');
    setReportBusy(false);
    setPartPicks({});
    setTimeLeft(questionSeconds > 0 ? questionSeconds : 0);

    // Clear any running interval or pending advance timer immediately
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, [localIndex, timerSeconds, questionSeconds, questions[localIndex]?.id]);

  // Arm the zero-second timeout only after a positive countdown renders for this question.
  useEffect(() => {
    if (questionSeconds > 0 && timeLeft > 0 && questions[localIndex]) {
      armedQuestionKeyRef.current = currentQuestionKey;
    }
  }, [questionSeconds, timeLeft, currentQuestionKey, localIndex, questions]);

  // 2. Timer Ticking Effect
  useEffect(() => {
    // Disable ticking if the card has no clock
    if (questionSeconds === 0) return;

    // The student is reading the report sheet, not answering: hold the clock.
    if (reportOpen) return;

    const currentQ = questions[localIndex];
    if (currentQ?.type === 'ESSAY' || isAnsweredRef.current || (viewState !== 'idle' && viewState !== 'enter')) {
       return;
    }

    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        return prev > 0 ? prev - 1 : 0;
      });
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [localIndex, viewState, questions[localIndex]?.id, questionSeconds, reportOpen]); 

  // 3. Timeout Trigger Effect
  useEffect(() => {
    // Disable timeout if the card has no clock
    if (questionSeconds === 0) return;

    const currentQ = questions[localIndex];
    if (
      timeLeft === 0 &&
      armedQuestionKeyRef.current === currentQuestionKey &&
      !isAnsweredRef.current &&
      currentQ?.type !== 'ESSAY' &&
      (viewState === 'idle' || viewState === 'enter')
    ) {
       handleTimeOut();
    }
  }, [timeLeft, viewState, localIndex, questionSeconds, currentQuestionKey]);


  const handleTimeOut = () => {
    if (isAnsweredRef.current) return;
    const currentQ = questions[localIndex];
    if (currentQ) {
       handleOptionClick(currentQ, "TIMEOUT");
    }
  };

  const handleOptionClick = (q: Question, value: string) => {
    // 1. Race Condition Guard
    if (isAnsweredRef.current) return;
    
    // 2. Visual State Guard
    if (viewState === 'feedback' || viewState === 'exit' || viewState === 'gap') return;
    if (viewState !== 'idle' && value !== 'TIMEOUT') return;

    // Lock immediately
    isAnsweredRef.current = true;
    armedQuestionKeyRef.current = '';
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    
    // 3. Commit Answer & update Emotional Momentum Streak
    onAnswer(q.id, value);
    const isCorrectAnswer = q.type !== 'ESSAY' && value.trim() === q.correctAnswer.trim();
    if (!blindMode && q.type !== 'ESSAY') {
      if (isCorrectAnswer) {
        setStreak(prev => prev + 1);
      } else {
        setStreak(0);
      }
    }

    // 4. Start Feedback Phase
    setViewState('feedback');

    // Only pause to show the answer explanation when the student actively picked a wrong answer
    // (never in blind mode, where correctness & explanations are withheld until submission).
    if (!blindMode && value !== 'TIMEOUT' && !isCorrectAnswer && findMicroeconomicsExplanation(q)) {
      setShowExplanation(true);
      return;
    }

    // 5. Auto Advance Logic (faster neutral advance in blind mode)
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(() => {
      advanceTimerRef.current = null;
      advanceToNext();
    }, blindMode ? 280 : 1200);
  };

  const pickPart = (partIndex: number, value: string) => {
    if (isAnsweredRef.current) return;
    if (viewState === 'feedback' || viewState === 'exit' || viewState === 'gap') return;
    if (viewState !== 'idle' && viewState !== 'enter') return;
    setPartPicks((prev) => ({ ...prev, [partIndex]: value }));
  };

  const submitParts = (q: Question) => {
    if (!q.parts || q.parts.length === 0) return;
    if (isAnsweredRef.current) return;
    if (viewState === 'feedback' || viewState === 'exit' || viewState === 'gap') return;
    if (viewState !== 'idle' && viewState !== 'enter') return;
    const combined = q.parts.map((_, i) => partPicks[i] ?? '').join('|');
    if (q.parts.some((_, i) => partPicks[i] === undefined)) return;

    isAnsweredRef.current = true;
    armedQuestionKeyRef.current = '';
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    onAnswer(q.id, combined);
    if (!blindMode) {
      setStreak((prev) => (isPartsAnswerCorrect(q, combined) ? prev + 1 : 0));
    }

    setViewState('feedback');
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(() => {
      advanceTimerRef.current = null;
      advanceToNext();
    }, blindMode ? 280 : 2600);
  };

  const advanceToNext = () => {
    if (isAdvancingRef.current) return;
    isAdvancingRef.current = true;
    clearTransitionTimers();
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    armedQuestionKeyRef.current = '';

    // Start Exit Animation
    setViewState('exit');

    scheduleTransition(() => {
      setViewState('gap');
      scheduleTransition(() => {
          const nextIndex = localIndex + 1;
          if (nextIndex < questions.length) {
            isAnsweredRef.current = false;
            setShowExplanation(false);
            setTimeLeft(questionSeconds > 0 ? questionSeconds : 0);
            setLocalIndex(nextIndex);
            setViewState('enter');
          } else {
            // CRITICAL FIX: Use the ref to call the latest onNext
            if (onNextRef.current) {
              onNextRef.current();
            }
          }
      }, 100);
    }, 200);
  };

  const continueAfterExplanation = () => {
    if (!showExplanation) return;
    setShowExplanation(false);
    advanceToNext();
  };

  useEffect(() => {
    if (showExplanation) explanationContinueRef.current?.focus();
  }, [showExplanation]);

  const handleEssayAnswer = (qId: string, value: string) => {
    onAnswer(qId, value);
  };
  
  const handleNextEssay = () => {
    advanceToNext();
  };

  // Force idle safety (only promotes 'enter' -> 'idle', never clobbers 'feedback'/'exit')
  useEffect(() => {
    if (viewState === 'enter') {
       const t = setTimeout(() => setViewState((prev) => (prev === 'enter' ? 'idle' : prev)), 260);
       return () => clearTimeout(t);
    }
  }, [localIndex, viewState, currentSectionTitle]);

  // A restored session (page refresh mid-exam) reopens at the first question
  // that has no answer yet, never an earlier one. If every question in this
  // section is already answered, the exam moves on to the next section.
  const didResumeRef = useRef(false);
  useEffect(() => {
    if (didResumeRef.current) return;
    didResumeRef.current = true;
    const firstUnanswered = questions.findIndex(
      (q) => !answers.some((a) => a.questionId === q.id)
    );
    if (firstUnanswered === -1) {
      if (onNextRef.current) onNextRef.current();
      return;
    }
    if (firstUnanswered > 0) {
      setLocalIndex(firstUnanswered);
      setViewState('enter');
    }
  }, [questions, answers]);

  const submitQuestionReport = async () => {
    const question = questions[localIndex];
    if (!question || reportBusy) return;
    setReportBusy(true);
    setReportError('');
    const result = await sendQuestionReport(question, currentSectionTitle, reportNote, reportReason);
    setReportBusy(false);
    if (result.ok) {
      setReportedQuestionIds((prev) => (prev.includes(question.id) ? prev : [...prev, question.id]));
      setReportSent(true);
      return;
    }
    setReportError(
      result.queued
        ? 'مقدرناش نوصل للسيرفر دلوقتي. البلاغ محفوظ على جهازك وهيتحاول يتبعت تاني.'
        : 'مقدرناش نبعت البلاغ، جرّب تاني.'
    );
  };

  // --- RENDER ---
  const currentQ = questions[localIndex];
  const showKeyboardHint = useDesktopKeyboard();

  // Clear pending timers when the paper unmounts.
  useEffect(() => () => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    if (timerRef.current) clearInterval(timerRef.current);
    clearTransitionTimers();
  }, []);

  // Desktop keyboard: 1-4 / A-D pick an option, 1/2 for صح وغلط, Enter confirms
  // the answer. There is deliberately no way to move between questions here:
  // answering is the only thing that moves the exam forward.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTextEntry(event.target as Element | null)) return;
      if (isModalOpen()) return;

      // Enter right after answering skips the feedback pause (the answer is
      // already recorded, so this is still the answer moving the exam on).
      if (event.key === 'Enter') {
        if (viewState === 'feedback' && advanceTimerRef.current) {
          event.preventDefault();
          clearTimeout(advanceTimerRef.current);
          advanceTimerRef.current = null;
          advanceToNext();
        } else if (viewState === 'idle' || viewState === 'enter') {
          const pending = questions[localIndex];
          if (pending && hasParts(pending) && pending.parts!.every((_, i) => partPicks[i] !== undefined)) {
            event.preventDefault();
            submitParts(pending);
          }
        }
        return;
      }

      const canAnswer = viewState === 'idle' || viewState === 'enter';
      if (!canAnswer) return;

      const q = questions[localIndex];
      if (!q) return;

      const latinDigits = '123456789';
      const arabicDigits = '١٢٣٤٥٦٧٨٩';
      const latinIndex = latinDigits.indexOf(event.key);
      const arabicIndex = arabicDigits.indexOf(event.key);
      let optionIndex = latinIndex !== -1 ? latinIndex : arabicIndex;
      if (optionIndex === -1 && event.key.length === 1) {
        const letter = 'abcd'.indexOf(event.key.toLowerCase());
        if (letter !== -1) optionIndex = letter;
      }
      if (optionIndex === -1) return;

      if (q.type === 'MCQ' && hasParts(q)) {
        const parts = q.parts!;
        const firstOpen = parts.findIndex((_, i) => partPicks[i] === undefined);
        const target = firstOpen === -1 ? parts.length - 1 : firstOpen;
        if (optionIndex < parts[target].options.length) {
          event.preventDefault();
          pickPart(target, optionIndex.toString());
        }
        return;
      }
      if (q.type === 'MCQ' && q.options && optionIndex < q.options.length) {
        event.preventDefault();
        handleOptionClick(q, optionIndex.toString());
        return;
      }
      if (q.type === 'TF' && optionIndex <= 1) {
        event.preventDefault();
        handleOptionClick(q, optionIndex === 0 ? 'true' : 'false');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [localIndex, questions, viewState, partPicks]);

  const answeredCount = answers.length;
  const safeTotal = totalQuestionsCount || 1; 
  const progressPercent = Math.min(100, Math.round((answeredCount / safeTotal) * 100));

  if (!currentQ || viewState === 'gap') {
    return <div className="w-full max-w-3xl mx-auto min-h-[60vh] flex items-center justify-center"></div>;
  }

  let animClass = "";
  if (viewState === 'enter') animClass = "animate-card-3d-in";
  else if (viewState === 'exit') animClass = "animate-card-3d-out";
  
  const isFeedbackPhase = viewState === 'feedback' || viewState === 'exit';
  const currentAnswer = answers.find(a => a.questionId === currentQ.id)?.answer;
  const parts = hasParts(currentQ) ? currentQ.parts! : null;
  const allPartsPicked = Boolean(parts && parts.every((_, i) => partPicks[i] !== undefined));
  const explanationInfo = findMicroeconomicsExplanation(currentQ);
  const explanation = explanationInfo?.reason;
  const explanationId = explanationInfo?.id;
  const keyedAnswer = currentQ.type === 'TF'
    ? (currentQ.correctAnswer === 'true' ? 'صح' : 'غلط')
    : currentQ.options?.[Number(currentQ.correctAnswer)] ?? currentQ.correctAnswer;
  const canonicalAnswer = explanationInfo?.source.options?.[Number(explanationInfo?.source.correctAnswer)];
  const disputedKey = explanationId === 'micro_mcq_9'
    || (explanationId === 'micro_mcq_57' && keyedAnswer !== canonicalAnswer)
    || (explanationId === 'micro_mcq_59' && !keyedAnswer.includes('70'));
  let answerToExplain = keyedAnswer;
  if (explanationId === 'micro_mcq_9') {
    answerToExplain = 'لا يوجد اختيار صحيح كما كُتب السؤال';
  } else if (explanationId === 'micro_mcq_57' && disputedKey) {
    answerToExplain = canonicalAnswer ?? keyedAnswer;
  } else if (explanationId === 'micro_mcq_59' && !keyedAnswer.includes('70')) {
    answerToExplain = 'السعر ١٥ والكمية ٧٠ (الاختيارات فيها خطأ)';
  }

  const getTimerTheme = () => {
    if (questionSeconds === 0) {
      return {
        stroke: '#E8D6D6',
        text: 'text-[#E8D6D6]',
        ringBg: 'border-white/10 bg-[#160305]',
      };
    }
    const quarterTime = Math.max(5, Math.floor(questionSeconds / 4));
    if (timeLeft > quarterTime) {
      return {
        stroke: '#FF4B4B',
        text: 'text-white',
        ringBg: 'border-white/10 bg-[#160305]',
      };
    }
    return {
      stroke: '#FF4B4B',
      text: 'text-[#FF4B4B]',
      ringBg: 'border-[#FF4B4B]/60 bg-[#2A0306]',
    };
  };

  const timerTheme = getTimerTheme();
  const timerRadius = 15;
  const timerCircumference = 2 * Math.PI * timerRadius;
  const timerFraction = questionSeconds > 0 ? Math.max(0, timeLeft / questionSeconds) : 1;
  const timerDashOffset = timerCircumference * (1 - timerFraction);

  const solutionModalOpeners: Record<string, () => void> = {
    fa_mcq_16: () => setShowSolutionModal16(true),
    fa_mcq_18: () => setShowSolutionModal18(true),
    fa_mcq_19: () => setShowSolutionModal19(true),
    fa_mcq_20: () => setShowSolutionModal20(true),
    fa_mcq_21: () => setShowSolutionModal21(true),
    fa_mcq_22: () => setShowSolutionModal22(true),
    fa_mcq_23: () => setShowSolutionModal23(true),
    fa_mcq_24: () => setShowSolutionModal24(true),
    fa_mcq_25: () => setShowSolutionModal25(true),
    fa_mcq_26: () => setShowSolutionModal26(true),
    fa_mcq_27: () => setShowSolutionModal27(true),
    fa_mcq_31: () => setShowSolutionModal31(true),
    fa_mcq_32: () => setShowSolutionModal(true),
    fa_mcq_33: () => setShowSolutionModal33(true),
    fa_mcq_34: () => setShowSolutionModal34(true),
    fa_mcq_42: () => setShowSolutionModal42(true),
    fa_mcq_43: () => setShowSolutionModal43(true),
    fa_mcq_44: () => setShowSolutionModal44(true),
    fa_mcq_57: () => setShowSolutionModal57(true),
  };
  const openCurrentSolutionModal = solutionModalOpeners[currentQ.id];
  const essayValue = answers.find((a) => a.questionId === currentQ.id)?.answer || '';

  return (
    <div
      className="w-full max-w-2xl mx-auto flex flex-col min-h-[74vh] relative text-right px-1 sm:px-2 pb-safe"
      dir="rtl"
    >
      {/* Focused Exam HUD (Clean hierarchy, >=44px touch targets, SVG-only status) */}
      <header className="pt-1 pb-4 sm:pb-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          {/* Exit & Section Info */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="touch-press min-h-[44px] px-3.5 rounded-full bg-[#190507] hover:bg-[#2A070B] border border-white/[0.12] hover:border-white/30 text-xs font-black text-[#F4E6E6] hover:text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
              title="إنهاء الامتحان"
              aria-label="خروج من الامتحان"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>خروج</span>
            </button>

            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-black text-white truncate">
                {currentSectionTitle}
              </h2>
              <div className="flex items-center gap-2 text-xs font-bold text-[#D9C2C2] tabular-nums">
                <span>
                  سؤال <strong className="text-white">{localIndex + 1}</strong> / {questions.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>{progressPercent}%</span>
              </div>
            </div>
          </div>

          {/* Streak Pill + Countdown Ring */}
          <div className="flex items-center gap-2 shrink-0">
            {blindMode && (
              <span className="inline-flex min-h-[34px] items-center gap-1.5 px-2.5 rounded-full bg-white/[0.08] border border-white/20 text-[#E8D6D6] text-[11px] font-black">
                وضع أعمى
              </span>
            )}
            {!blindMode && streak >= 2 && (
              <span className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 px-3 rounded-full bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black tabular-nums shadow-sm">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12.7 2.3a1 1 0 0 0-1.5.7c-.2 2.2-1.2 3.8-2.8 5.2C6.8 9.6 5.5 11.4 5.5 14a6.5 6.5 0 0 0 13 0c0-3.2-1.8-5.9-3.7-8.2-.7-.8-1.4-2.1-2.1-3.5Zm-.7 15.7a2.5 2.5 0 0 1-2.5-2.5c0-1.1.6-2 1.5-2.8.6-.5 1.1-1.1 1.4-1.8.8 1.1 2.1 2.6 2.1 4.6a2.5 2.5 0 0 1-2.5 2.5Z" />
                </svg>
                <span>{streak} متتالية</span>
              </span>
            )}

            {currentQ.type !== 'ESSAY' && (
              <div
                className={`min-h-[42px] px-3 rounded-full border inline-flex items-center gap-2 transition-colors ${timerTheme.ringBg}`}
                title="الوقت المتبقي للسؤال"
                aria-label={questionSeconds === 0 ? 'وقت مفتوح' : `الوقت المتبقي ${timeLeft} ثانية`}
              >
                <svg className="w-6 h-6 -rotate-90 shrink-0" viewBox="0 0 36 36" aria-hidden="true">
                  <circle
                    cx="18"
                    cy="18"
                    r={timerRadius}
                    stroke="rgba(255, 255, 255, 0.14)"
                    strokeWidth="3"
                    fill="transparent"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r={timerRadius}
                    stroke={timerTheme.stroke}
                    strokeWidth="3"
                    strokeLinecap="round"
                    fill="transparent"
                    strokeDasharray={timerCircumference}
                    strokeDashoffset={timerDashOffset}
                    style={{ transition: 'stroke-dashoffset 0.9s linear, stroke 0.3s ease' }}
                  />
                </svg>
                <span className={`text-xs sm:text-sm font-black tabular-nums ${timerTheme.text}`}>
                  {questionSeconds === 0 ? 'مفتوح' : `${timeLeft}ث`}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Precision Linear Progress Track */}
        <div
          className="w-full h-1.5 bg-white/[0.09] rounded-full overflow-hidden"
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full bg-gradient-to-l from-[#FF4B4B] to-[#D90D0D] transition-[width] duration-300 ease-out motion-reduce:transition-none rounded-full"
            style={{ width: `${Math.max(4, progressPercent)}%` }}
          />
        </div>

        {/* Keyboard hint: desktop only (never on a phone) */}
        {showKeyboardHint && currentQ.type !== 'ESSAY' && (
          <div
            className="hidden lg:flex items-center justify-center gap-1.5 flex-wrap kb-hint select-none"
            dir="rtl"
            aria-hidden="true"
          >
            {currentQ.type === 'TF' ? (
              <span className="inline-flex items-center gap-1">
                <kbd className="kb-key">1</kbd> صح
                <span className="opacity-50">·</span>
                <kbd className="kb-key">2</kbd> غلط
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <kbd className="kb-key">1</kbd>
                <span className="opacity-50">–</span>
                <kbd className="kb-key">4</kbd> اختيار
              </span>
            )}
            <span className="opacity-50">·</span>
            <span className="inline-flex items-center gap-1">
              <kbd className="kb-key">Enter</kbd> تأكيد
            </span>
            <span className="opacity-50">·</span>
            <span className="inline-flex items-center gap-1">مفيش رجوع لسؤال فات</span>
          </div>
        )}
      </header>

      {/* Main Question Stage */}
      <main className={`flex-1 pb-6 sm:pb-8 flex flex-col justify-center ${animClass} motion-reduce:animate-none`}>
        {/* Architectural Editorial Question Surface */}
        <section className="relative overflow-hidden bg-[#150305] border border-white/[0.11] rounded-[24px] p-5 sm:p-7 mb-4 sm:mb-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_22px_52px_rgba(0,0,0,0.58)] space-y-4">
          {/* Hairline Top Accent Beam */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-l from-transparent via-[#FF4B4B]/70 to-transparent"
          />

          {/* Card Metadata Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black tabular-nums">
                سؤال {String(localIndex + 1).padStart(2, '0')}
              </span>
              <span className="text-xs font-bold text-[#D9C2C2] tabular-nums">
                ({Math.min(answeredCount, totalQuestionsCount)} / {totalQuestionsCount} إجمالي)
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {streak >= 2 && (
                <span className="sm:hidden inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black tabular-nums">
                  <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12.7 2.3a1 1 0 0 0-1.5.7c-.2 2.2-1.2 3.8-2.8 5.2C6.8 9.6 5.5 11.4 5.5 14a6.5 6.5 0 0 0 13 0c0-3.2-1.8-5.9-3.7-8.2-.7-.8-1.4-2.1-2.1-3.5Zm-.7 15.7a2.5 2.5 0 0 1-2.5-2.5c0-1.1.6-2 1.5-2.8.6-.5 1.1-1.1 1.4-1.8.8 1.1 2.1 2.6 2.1 4.6a2.5 2.5 0 0 1-2.5 2.5Z" />
                  </svg>
                  <span>{streak}</span>
                </span>
              )}
              {currentQ.isImportant && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D90D0D]/30 border border-[#FF4B4B]/55 text-[#FFE0E0] text-[11px] font-black">
                  <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                  <span>سؤال مهم</span>
                </span>
              )}
              {currentSectionTitle === 'الترجمة إلى العربية' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/[0.12] text-[#F4E6E6] text-[11px] font-bold">
                  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m5 8 6 6" />
                    <path d="m4 14 6-6 2-3" />
                    <path d="M2 5h12" />
                    <path d="M7 2h1" />
                    <path d="m22 22-5-10-5 10" />
                    <path d="M14 18h6" />
                  </svg>
                  <span>ترجم للعربية</span>
                </span>
              )}
            </div>
          </div>

          {/* Media Display Frame */}
          {currentQ.media && (
            <div className="flex justify-center w-full">
              {currentQ.media.type === 'image' && (
                <img
                  src={currentQ.media.url}
                  alt="مرفق السؤال"
                  className="max-h-56 sm:max-h-64 rounded-2xl border border-white/[0.12] object-contain bg-[#0D0102]"
                />
              )}
              {currentQ.media.type === 'video' && (
                <video
                  src={currentQ.media.url}
                  controls
                  className="max-h-56 sm:max-h-64 w-full max-w-lg rounded-2xl border border-white/[0.12] bg-[#0D0102]"
                />
              )}
              {currentQ.media.type === 'audio' && (
                <div className="w-full bg-[#0D0102]/90 p-3.5 rounded-2xl border border-white/[0.1]">
                  <div className="text-xs text-[#F4E6E6] font-bold mb-2">
                    استمع للمقطع الصوتي:
                  </div>
                  <audio src={currentQ.media.url} controls className="w-full" />
                </div>
              )}
            </div>
          )}

          {/* Context / Given Data Inset */}
          {currentQ.context && (
            <div className="p-3.5 sm:p-4 bg-[#0D0102]/85 border border-white/[0.1] border-r-2 border-r-[#FF4B4B] rounded-2xl text-[#F4E6E6] space-y-1.5 overflow-y-auto max-h-44 sm:max-h-none custom-scrollbar">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#FF6B6B]">
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" x2="8" y1="13" y2="13" />
                  <line x1="16" x2="8" y1="17" y2="17" />
                </svg>
                <span>معطيات المسألة</span>
              </div>
              <div className="text-xs sm:text-sm md:text-base font-medium leading-relaxed whitespace-pre-wrap text-[#F4E6E6]">
                {currentQ.context}
              </div>
            </div>
          )}

          {/* Main Question Prompt */}
          <h3 className="text-base sm:text-xl md:text-[22px] font-black text-white leading-[1.7] text-right whitespace-pre-wrap">
            {currentQ.text}
          </h3>

          {/* Unified Step-by-Step Solution Modal Trigger (hidden in blind mode) */}
          {!blindMode && openCurrentSolutionModal && (
            <div className="pt-2 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openCurrentSolutionModal();
                }}
                className="touch-press min-h-[44px] inline-flex items-center gap-2 main-cta-btn shine-sweep text-xs sm:text-sm px-5 py-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
                  <path d="M9 18h6" />
                  <path d="M10 22h4" />
                </svg>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {/* Quiet report affordance: one tap, no effect on the answer or progress */}
          <div className="pt-1 flex justify-end">
            {reportedQuestionIds.includes(currentQ.id) ? (
              <span className="inline-flex items-center gap-1.5 px-1 py-1 text-[11px] sm:text-xs font-bold text-emerald-300/90">
                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>وصلنا بلاغك عن السؤال ده</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setReportSent(false);
                  setReportError('');
                  setReportOpen(true);
                }}
                className="touch-press inline-flex items-center gap-1.5 min-h-[36px] px-2 py-1 rounded-lg text-[11px] sm:text-xs font-bold text-[#D9C2C2]/60 hover:text-[#FF8D8D] hover:bg-white/[0.04] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                  <line x1="4" x2="4" y1="22" y2="15" />
                </svg>
                <span>السؤال ده غلط؟</span>
              </button>
            )}
          </div>
        </section>

        {/* --- OPTIONS (Accessible SelectionCards with Crisp Semantic States) --- */}
        <div className="flex flex-col gap-2.5 sm:gap-3 relative">
          {/* Multi-statement MCQ: one numbered question, statements I / II / III */}
          {currentQ.type === 'MCQ' && parts && (
            <div className="flex flex-col gap-3 sm:gap-3.5">
              {parts.map((part, partIndex) => {
                const picked = partPicks[partIndex];
                const partKey = String(part.correctAnswer);
                return (
                  <div
                    key={`${part.label}-${partIndex}`}
                    className="rounded-2xl border border-white/[0.1] bg-[#120204]/70 p-3 sm:p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <span className="shrink-0 mt-0.5 inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/50 px-1.5 text-[11px] font-black text-white tabular-nums">
                        {part.label}
                      </span>
                      <p className="text-sm sm:text-base font-black text-white leading-relaxed whitespace-pre-wrap">
                        {part.text}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2">
                      {part.options.map((optText, optIdx) => {
                        const valStr = optIdx.toString();
                        const isSelected = picked === valStr;
                        const isCorrect = valStr === partKey;
                        const letters = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
                        const letter = letters[optIdx] || String(optIdx + 1);

                        let cardClass =
                          'touch-press group relative w-full p-3 sm:p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-colors duration-200 select-none min-h-[54px] text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ';
                        let badgeClass =
                          'exam-opt-badge w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 transition-colors border ';
                        let statusBadge: React.ReactNode = null;

                        if (viewState === 'idle' || viewState === 'enter') {
                          cardClass += isSelected
                            ? 'bg-[#2A070B] border-[#FF4B4B]/70 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_6px_18px_rgba(0,0,0,0.4)]'
                            : 'bg-[#180406] border-white/[0.12] hover:bg-[#24060A] hover:border-[#FF4B4B]/60 cursor-pointer text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_6px_18px_rgba(0,0,0,0.4)]';
                          badgeClass += isSelected
                            ? 'bg-[#F4F0F0] border-white text-[#8A0A0A]'
                            : 'bg-white/[0.08] border-white/[0.14] text-[#F4E6E6] group-hover:bg-[#F4F0F0] group-hover:text-[#8A0A0A] group-hover:border-white';
                        } else if (isFeedbackPhase) {
                          if (blindMode) {
                            cardClass += isSelected
                              ? 'bg-white/[0.12] border-white/60 text-white z-10'
                              : 'opacity-80 border-white/[0.08] bg-[#120204]/80 text-[#E8D6D6]';
                            badgeClass += isSelected
                              ? 'bg-[#F4F0F0] border-white text-[#8A0A0A]'
                              : 'bg-white/[0.08] border-white/[0.12] text-[#E8D6D6]';
                          } else if (isSelected && isCorrect) {
                            cardClass += 'exam-opt-correct bg-emerald-950/90 border-emerald-400 text-white z-10';
                            badgeClass += 'bg-emerald-700 border-emerald-300 text-white';
                            statusBadge = (
                              <span className="exam-opt-status px-2.5 py-1 rounded-full bg-emerald-700 border border-emerald-300/70 text-white text-xs font-black shrink-0">صح</span>
                            );
                          } else if (isSelected && !isCorrect) {
                            cardClass += 'exam-opt-wrong bg-[#3D060B] border-[#FF4B4B] text-white animate-shake motion-reduce:animate-none z-10';
                            badgeClass += 'bg-[#B91C1C] border-[#FF7070] text-white';
                            statusBadge = (
                              <span className="exam-opt-status px-2.5 py-1 rounded-full bg-[#B91C1C]/90 border border-[#FF7070]/80 text-white text-xs font-black shrink-0">خطأ</span>
                            );
                          } else if (isCorrect) {
                            cardClass += 'exam-opt-correct bg-emerald-950/75 border-emerald-400/80 text-white';
                            badgeClass += 'bg-emerald-700 border-emerald-300 text-white';
                            statusBadge = (
                              <span className="exam-opt-status px-2.5 py-1 rounded-full bg-emerald-700 border border-emerald-300/65 text-white text-xs font-black shrink-0">الصح</span>
                            );
                          } else {
                            cardClass += 'exam-opt-dimmed opacity-85 border-white/[0.08] bg-[#120204]/80 text-[#E8D6D6]';
                            badgeClass += 'bg-white/[0.08] border-white/[0.12] text-[#E8D6D6]';
                          }
                        }

                        return (
                          <button
                            key={valStr}
                            type="button"
                            disabled={isFeedbackPhase}
                            aria-pressed={isSelected}
                            className={cardClass}
                            onClick={() => pickPart(partIndex, valStr)}
                          >
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                              <span className={badgeClass}>{letter}</span>
                              <span className="text-sm sm:text-base font-bold leading-snug">{optText}</span>
                            </div>
                            {statusBadge}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {!isFeedbackPhase && (
                <button
                  type="button"
                  onClick={() => submitParts(currentQ)}
                  disabled={!allPartsPicked}
                  className={`touch-press w-full min-h-[52px] rounded-2xl px-5 py-3 text-sm sm:text-base font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                    allPartsPicked
                      ? 'main-cta-btn shine-sweep text-white cursor-pointer'
                      : 'bg-white/[0.06] border border-white/[0.12] text-[#D9C2C2]/55 cursor-not-allowed'
                  }`}
                >
                  {allPartsPicked ? 'تأكيد الإجابة' : `اختار إجابة لكل عبارة (${parts.length})`}
                </button>
              )}
            </div>
          )}

          {/* MCQ Options */}
          {currentQ.type === 'MCQ' && !parts &&
            currentQ.options?.map((optText, optIdx) => {
              const valStr = optIdx.toString();
              const isSelected = currentAnswer === valStr;
              const isCorrect = valStr === currentQ.correctAnswer;
              const letters = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
              const letter = letters[optIdx] || String(optIdx + 1);

              let cardClass =
                'touch-press group relative w-full p-3.5 sm:p-4 rounded-2xl border flex items-center justify-between gap-3 transition-colors duration-200 select-none min-h-[60px] text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ';
              let badgeClass =
                'exam-opt-badge w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 transition-colors border ';
              let statusBadge: React.ReactNode = null;

              if (viewState === 'idle' || viewState === 'enter') {
                cardClass +=
                  'bg-[#180406] border-white/[0.12] hover:bg-[#24060A] hover:border-[#FF4B4B]/60 cursor-pointer text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_6px_18px_rgba(0,0,0,0.4)]';
                badgeClass +=
                  'bg-white/[0.08] border-white/[0.14] text-[#F4E6E6] group-hover:bg-[#F4F0F0] group-hover:text-[#8A0A0A] group-hover:border-white';
              } else if (isFeedbackPhase) {
                if (blindMode) {
                  if (isSelected) {
                    cardClass +=
                      'bg-white/[0.12] border-white/60 text-white z-10';
                    badgeClass += 'bg-[#F4F0F0] border-white text-[#8A0A0A]';
                  } else {
                    cardClass += 'opacity-80 border-white/[0.08] bg-[#120204]/80 text-[#E8D6D6]';
                    badgeClass += 'bg-white/[0.08] border-white/[0.12] text-[#E8D6D6]';
                  }
                } else if (isSelected && isCorrect) {
                  cardClass +=
                    'exam-opt-correct bg-emerald-950/90 border-emerald-400 text-white z-10 shadow-[0_8px_24px_rgba(16,185,129,0.28)]';
                  badgeClass += 'bg-emerald-700 border-emerald-300 text-white';
                  statusBadge = (
                    <span className="exam-opt-status px-2.5 py-1 rounded-full bg-emerald-700 border border-emerald-300/70 text-white text-xs font-black inline-flex items-center gap-1 shrink-0">
                      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      <span>صح</span>
                    </span>
                  );
                } else if (isSelected && !isCorrect) {
                  cardClass +=
                    'exam-opt-wrong bg-[#3D060B] border-[#FF4B4B] text-white animate-shake motion-reduce:animate-none z-10 shadow-[0_8px_24px_rgba(255,75,75,0.3)]';
                  badgeClass += 'bg-[#B91C1C] border-[#FF7070] text-white';
                  statusBadge = (
                    <span className="exam-opt-status px-2.5 py-1 rounded-full bg-[#B91C1C]/90 border border-[#FF7070]/80 text-white text-xs font-black inline-flex items-center gap-1 shrink-0">
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                      <span>خطأ</span>
                    </span>
                  );
                } else if (isCorrect) {
                  cardClass += 'exam-opt-correct bg-emerald-950/75 border-emerald-400/80 text-white';
                  badgeClass += 'bg-emerald-700 border-emerald-300 text-white';
                  statusBadge = (
                    <span className="exam-opt-status px-2.5 py-1 rounded-full bg-emerald-700 border border-emerald-300/65 text-white text-xs font-black inline-flex items-center gap-1 shrink-0">
                      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      <span>الصح</span>
                    </span>
                  );
                } else {
                  cardClass += 'exam-opt-dimmed opacity-85 border-white/[0.08] bg-[#120204]/80 text-[#E8D6D6]';
                  badgeClass += 'bg-white/[0.08] border-white/[0.12] text-[#E8D6D6]';
                }
              }

              return (
                <button
                  key={valStr}
                  type="button"
                  disabled={isFeedbackPhase}
                  aria-pressed={isSelected}
                  className={cardClass}
                  onClick={() => handleOptionClick(currentQ, valStr)}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <span className={badgeClass}>{letter}</span>
                    <span className="text-sm sm:text-base font-bold leading-snug">{optText}</span>
                  </div>
                  {statusBadge}
                </button>
              );
            })}

          {/* TF Options (Unbiased symmetric SelectionCards) */}
          {currentQ.type === 'TF' && (
            <div className="grid grid-cols-2 gap-3.5 items-stretch w-full pt-1">
              {(['true', 'false'] as const).map((valStr) => {
                const label = valStr === 'true' ? 'صح' : 'خطأ';
                const isSelected = currentAnswer === valStr;
                const isCorrect = valStr === currentQ.correctAnswer;

                let btnClass =
                  'touch-press group relative min-h-[124px] py-6 sm:py-7 px-4 rounded-[22px] border font-black text-lg sm:text-2xl flex flex-col items-center justify-center gap-3 transition-colors duration-200 select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ';
                let iconWell =
                  'exam-opt-badge w-12 h-12 rounded-2xl flex items-center justify-center border transition-colors ';

                if (viewState === 'idle' || viewState === 'enter') {
                  btnClass +=
                    'bg-[#180406] border-white/[0.12] text-white hover:bg-[#24060A] hover:border-[#FF4B4B]/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_26px_rgba(0,0,0,0.45)]';
                  iconWell +=
                    valStr === 'true'
                      ? 'bg-white/[0.08] border-white/[0.14] text-emerald-400 group-hover:bg-emerald-500/20 group-hover:border-emerald-400/60'
                      : 'bg-white/[0.08] border-white/[0.14] text-[#FF4B4B] group-hover:bg-[#D90D0D]/25 group-hover:border-[#FF4B4B]/60';
                } else if (isFeedbackPhase) {
                  if (blindMode) {
                    if (isSelected) {
                      btnClass += 'bg-white/[0.12] border-white/60 text-white';
                      iconWell += 'bg-[#F4F0F0] border-white text-[#8A0A0A]';
                    } else {
                      btnClass += 'opacity-80 border-white/[0.08] bg-[#120204]/80 text-[#E8D6D6]';
                      iconWell += 'bg-white/[0.08] border-white/[0.12] text-[#E8D6D6]';
                    }
                  } else if (isSelected && isCorrect) {
                    btnClass +=
                      'exam-opt-correct bg-emerald-950/90 border-emerald-400 text-white shadow-[0_10px_30px_rgba(16,185,129,0.3)]';
                    iconWell += 'bg-emerald-700 border-emerald-300 text-white';
                  } else if (isSelected && !isCorrect) {
                    btnClass +=
                      'exam-opt-wrong bg-[#3D060B] border-[#FF4B4B] text-white animate-shake motion-reduce:animate-none shadow-[0_10px_30px_rgba(255,75,75,0.32)]';
                    iconWell += 'bg-[#B91C1C] border-[#FF7070] text-white';
                  } else if (isCorrect) {
                    btnClass += 'exam-opt-correct bg-emerald-950/75 border-emerald-400/80 text-white';
                    iconWell += 'bg-emerald-700 border-emerald-300 text-white';
                  } else {
                    btnClass += 'exam-opt-dimmed opacity-85 border-white/[0.08] bg-[#120204]/80 text-[#E8D6D6]';
                    iconWell += 'bg-white/[0.08] border-white/[0.12] text-[#E8D6D6]';
                  }
                }

                return (
                  <button
                    key={valStr}
                    type="button"
                    disabled={isFeedbackPhase}
                    aria-pressed={isSelected}
                    className={btnClass}
                    onClick={() => handleOptionClick(currentQ, valStr)}
                  >
                    <span className={iconWell}>
                      {valStr === 'true' ? (
                        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      )}
                    </span>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Essay Input */}
          {currentQ.type === 'ESSAY' && (
            <div className="flex flex-col gap-3.5 animate-card-3d-in motion-reduce:animate-none w-full">
              <div className="bg-[#150305] rounded-2xl border border-white/[0.12] focus-within:border-[#FF4B4B] focus-within:ring-2 focus-within:ring-[#FF4B4B]/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors overflow-hidden">
                <div className="flex items-center justify-between px-4 pt-3 pb-1 border-b border-white/[0.06] text-[11px] font-bold text-[#D9C2C2]">
                  <label htmlFor={`essay-input-${currentQ.id}`}>
                    {currentSectionTitle === 'الترجمة إلى العربية'
                      ? 'الترجمة المطلوبة'
                      : 'إجابتك المقالية'}
                  </label>
                  <span className="tabular-nums">{essayValue.length} حرف</span>
                </div>
                <textarea
                  id={`essay-input-${currentQ.id}`}
                  className="w-full bg-transparent p-4 sm:p-5 text-sm sm:text-base md:text-lg min-h-[165px] sm:min-h-[200px] focus:outline-none text-white placeholder:text-[#B89B9B] leading-relaxed text-right"
                  placeholder={
                    currentSectionTitle === 'الترجمة إلى العربية'
                      ? 'اكتب الترجمة العربية للعبارة هنا...'
                      : 'اكتب إجابتك هنا...'
                  }
                  onChange={(e) => handleEssayAnswer(currentQ.id, e.target.value)}
                  value={essayValue}
                />
              </div>
              <button
                ref={nextBtnMagnetic.ref}
                style={nextBtnMagnetic.style}
                onPointerMove={nextBtnMagnetic.onPointerMove}
                onPointerLeave={nextBtnMagnetic.onPointerLeave}
                type="button"
                onClick={handleNextEssay}
                className="touch-press min-h-[48px] main-cta-btn w-full sm:w-auto sm:self-end px-8 py-3.5 text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
              >
                <span>
                  {localIndex + 1 >= questions.length && isLastSection ? 'إنهاء الامتحان' : 'السؤال التالي'}
                </span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
            </div>
          )}
        </div>
      </main>

      {reportOpen && (
        <div
          className="fixed inset-0 z-[150] bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in text-right"
          dir="rtl"
          role="presentation"
          onClick={() => setReportOpen(false)}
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
                  إيه الغلط؟ (اختياري) — البلاغ بيوصل للإدارة، والامتحان شغال زي ما هو.
                </p>
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setReportOpen(false)}
                className="touch-press shrink-0 w-9 h-9 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-white text-sm font-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            {reportSent ? (
              <div className="space-y-4">
                <p className="text-sm font-black text-emerald-300 inline-flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>تم الإرسال، شكراً — كمل امتحانك عادي</span>
                </p>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="touch-press w-full min-h-[44px] rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-sm font-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
                >
                  تمام
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2" role="group" aria-label="نوع الغلط">
                  {REPORT_REASONS.map((option) => {
                    const active = reportReason === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setReportReason(active ? null : option.id)}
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
                    value={reportNote}
                    onChange={(event) => setReportNote(event.target.value.slice(0, 600))}
                    rows={3}
                    maxLength={600}
                    placeholder="مثال: الاختيار (ب) هو الصح والإجابة المسجلة غلط..."
                    className="w-full p-3 bg-[#0D0102] border border-[#FF4B4B]/30 text-white rounded-xl focus:outline-none focus:border-[#FF4B4B] placeholder:text-[#E8D6D6]/50 text-sm resize-none"
                  />
                </label>

                {reportError && <p className="text-[11px] font-bold text-[#FF8D8D]">{reportError}</p>}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={reportBusy}
                    onClick={() => void submitQuestionReport()}
                    className="touch-press flex-1 min-h-[44px] rounded-xl bg-[#D90D0D] hover:bg-[#FF4B4B] disabled:opacity-60 text-white text-sm font-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
                  >
                    {reportBusy ? 'بيتبعت...' : 'إرسال البلاغ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="touch-press min-h-[44px] px-4 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/25 text-[#E8D6D6] text-sm font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showExplanation && explanation && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 pt-20 sm:pt-24"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="micro-answer-title"
            className="w-full max-w-lg max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-[24px] border border-white/20 bg-[#190507] p-5 sm:p-7 shadow-2xl text-right"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="mb-2 text-xs font-black text-[#FF8D8D]">راجع إجابتك على مهلك</p>
            <h2 id="micro-answer-title" className="text-xl sm:text-2xl font-black text-white mb-5">الإجابة الصح وليه؟</h2>
            {disputedKey && (
              <p className="mb-4 rounded-xl border border-amber-400/50 bg-amber-950/40 p-3 text-sm font-bold leading-relaxed text-amber-100">
                تنبيه: مفتاح السؤال الحالي مختلف عن الحل الصحيح. التقييم الموجود في الموقع قد يحتسب هذا السؤال على المفتاح القديم.
              </p>
            )}
            <div className="rounded-2xl border border-emerald-400/50 bg-emerald-950/50 p-4 mb-4">
              <p className="text-sm font-black text-emerald-300 mb-1">الإجابة الصح{disputedKey ? ' حسب الحل' : ''}</p>
              <p className="text-base sm:text-lg font-black leading-relaxed text-white">{answerToExplain}</p>
            </div>
            {explanationId === 'micro_mcq_45' ? (
              <div className="space-y-3.5 mb-6">
                {/* 1. يعني إيه السؤال؟ */}
                <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-3.5 sm:p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-black text-[#FF8D8D]">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                      <path d="M12 17h.01" />
                    </svg>
                    <span>يعني إيه السؤال؟</span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold leading-[1.85] text-[#F4E6E6]">
                    يعني الحكومة بتحدد أعلى سعر مسموح للتاجر إنه يبيع بيه السلعة، وممنوع يبيع بأكتر منه.
                  </p>
                </div>

                {/* 2. مثال من الحياة */}
                <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-black text-[#FF8D8D]">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                      <path d="M3 6h18" />
                      <path d="M16 10a4 4 0 0 1-8 0" />
                    </svg>
                    <span>مثال من الحياة:</span>
                  </div>
                  <ul className="space-y-1.5 text-xs sm:text-sm font-semibold text-[#F4E6E6] leading-relaxed">
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
                      <span>سعر كيلو السكر الطبيعي في السوق: <strong className="text-white">40 جنيه</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#FF4B4B] shrink-0" aria-hidden="true" />
                      <span>الحكومة حددت أقصى سعر للبيع: <strong className="text-white">25 جنيه</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                      <span>الناس هتطلب سكر أكتر لأنه بقى أرخص.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" aria-hidden="true" />
                      <span>المنتجين هيعرضوا سكر أقل لأن مكسبهم قل.</span>
                    </li>
                  </ul>
                </div>

                {/* 3. رسم توضيحي بشريطين أفقيين */}
                <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-3.5 sm:p-4 space-y-3" aria-label="رسم توضيحي للطلب والعرض والعجز">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-black text-[#FF8D8D]">
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                        <line x1="18" x2="18" y1="20" y2="10" />
                        <line x1="12" x2="12" y1="20" y2="4" />
                        <line x1="6" x2="6" y1="20" y2="14" />
                      </svg>
                      <span>الفرق بين الطلب والعرض:</span>
                    </div>
                  </div>

                  {/* Bar 1: Demand 100 kg (Green, 100%) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-black">
                      <span className="text-emerald-300">الطلب</span>
                      <span className="text-white tabular-nums">100 كيلو</span>
                    </div>
                    <div className="w-full h-4 rounded-full bg-black/30 p-0.5 overflow-hidden border border-white/10">
                      <div
                        className="h-full rounded-full bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.45)]"
                        style={{ width: '100%' }}
                      />
                    </div>
                  </div>

                  {/* Bar 2: Supply 60 kg (Blue, 60% of first bar) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-black">
                      <span className="text-sky-300">العرض</span>
                      <span className="text-white tabular-nums">60 كيلو</span>
                    </div>
                    <div className="w-full h-4 rounded-full bg-black/30 p-0.5 overflow-hidden border border-white/10 flex items-center">
                      <div
                        className="h-full rounded-full bg-sky-500 shadow-[0_0_12px_rgba(14,165,233,0.45)]"
                        style={{ width: '60%' }}
                      />
                    </div>
                  </div>

                  {/* Shortage Callout: 40 kg (Red) */}
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-red-400/50 bg-red-500/15 px-3 py-2">
                    <div className="flex items-center gap-1.5 text-xs font-black text-red-300">
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                        <path d="M12 9v4" />
                        <path d="M12 17h.01" />
                      </svg>
                      <span>العجز في السوق</span>
                    </div>
                    <span className="text-xs sm:text-sm font-black text-red-300 tabular-nums">40 كيلو</span>
                  </div>
                </div>

                {/* 4. ليه الإجابة دي صح؟ */}
                <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-3.5 sm:p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-black text-[#FF8D8D]">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                      <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
                      <path d="M9 18h6" />
                      <path d="M10 22h4" />
                    </svg>
                    <span>ليه الإجابة دي صح؟</span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold leading-[1.9] text-[#F4E6E6]">
                    {explanation}
                  </p>
                </div>

                {/* 5. احفظها للامتحان */}
                <div className="rounded-2xl border border-amber-400/50 bg-amber-950/40 p-3.5 sm:p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-amber-300">
                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                    <span>احفظها للامتحان:</span>
                  </div>
                  <p className="text-xs sm:text-sm font-black text-white leading-relaxed">
                    سعر أقل ← طلب أكتر + عرض أقل ← عجز في السوق.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 mb-6">
                <p className="text-sm font-black text-[#FF8D8D] mb-2">ليه دي صح؟</p>
                <p className="text-sm sm:text-base font-semibold leading-[1.9] whitespace-pre-wrap text-[#F4E6E6]">{explanation}</p>
              </div>
            )}
            <button
              ref={(node) => {
                (explanationContinueRef as React.MutableRefObject<HTMLButtonElement | null>).current = node;
                nextBtnMagnetic.ref.current = node;
              }}
              style={nextBtnMagnetic.style}
              onPointerMove={nextBtnMagnetic.onPointerMove}
              onPointerLeave={nextBtnMagnetic.onPointerLeave}
              type="button"
              onClick={continueAfterExplanation}
              className="touch-press main-cta-btn min-h-[48px] w-full rounded-xl px-5 py-3 font-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {localIndex + 1 >= questions.length && isLastSection ? 'شوف النتيجة' : 'السؤال التالي'}
            </button>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 32 */}
      {showSolutionModal && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حل مسألة هامش الأمان</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب ربح الوحدة (هامش المساهمة)
                </h5>
                <p className="leading-relaxed text-slate-300">
                  كل وحدة تُباع بسعر <strong className="text-white font-black text-base">9 جنيه</strong>، وتكلفتها المتغيرة <strong className="text-white font-black text-base">6 جنيه</strong>.
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  9 − 6 = 3 جنيه
                </div>
                <span className="text-slate-400 text-xs text-right block">يعني كل وحدة تساهم بـ 3 جنيه في تغطية التكاليف الثابتة.</span>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نقطة التعادل
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نقطة التعادل هي عدد الوحدات التي تغطي التكاليف الثابتة فقط دون ربح أو خسارة. التكاليف الثابتة تبلغ <strong className="text-white font-black">54,000 جنيه</strong>.
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  54,000 ÷ 3 = 18,000 وحدة
                </div>
                <span className="text-slate-400 text-xs text-right block">يعني لازم الشركة تبيع 18,000 وحدة على الأقل حتى لا تخسر.</span>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب المبيعات الفعلية بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات الفعلية الإجمالية قيمتها <strong className="text-white font-black">180,000 جنيه</strong> وسعر بيع الوحدة <strong className="text-white font-black">9 جنيه</strong>.
                </p>
                <p className="text-xs text-slate-300 mt-2 font-bold select-none text-right block">عدد الوحدات المباعة:</p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  180,000 ÷ 9 = 20,000 وحدة
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">4️⃣</span> نحسب هامش الأمان
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  هامش الأمان يمثل الفرق بين المبيعات الفعلية ومبيعات التعادل:
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-lg font-bold border border-white/10">
                  هامش الأمان = المبيعات الفعلية − مبيعات التعادل
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  20,000 − 18,000 = 2,000 وحدة
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 16 */}
      {showSolutionModal16 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حل التكاليف الثابتة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal16(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 عدد الوحدات المباعة = <span className="text-white font-bold">3,000 وحدة</span></div>
              <div>💰 سعر بيع الوحدة = <span className="text-white font-bold">100 جنيه</span></div>
              <div>📉 التكلفة المتغيرة للوحدة = <span className="text-white font-bold">60 جنيه</span></div>
              <div>💵 صافي الدخل = <span className="text-white font-bold">50,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب إجمالي المبيعات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  إجمالي المبيعات = عدد الوحدات × سعر البيع
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  3,000 × 100 = 300,000 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب إجمالي التكاليف المتغيرة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  إجمالي التكاليف المتغيرة = عدد الوحدات × التكلفة المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  3,000 × 60 = 180,000 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = إجمالي المبيعات − إجمالي التكاليف المتغيرة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  300,000 − 180,000 = 120,000 جنيه
                </div>
                <div className="text-xs text-slate-400 mt-2">
                  💡 أو مباشرة بضرب هامش مساهمة الوحدة:
                  <div className="font-mono bg-black/25 p-1 mt-1 rounded text-center text-slate-300 font-bold border border-white/5">
                    (100 − 60) × 3,000 = 40 × 3,000 = 120,000 جنيه
                  </div>
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">4️⃣</span> نستخدم معادلة صافي الدخل
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  صافي الدخل = هامش المساهمة − التكاليف الثابتة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-base font-bold border border-white/10">
                  50,000 = 120,000 − التكاليف الثابتة
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  إذن، التكاليف الثابتة = 120,000 − 50,000
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  التكاليف الثابتة = 70,000 جنيه
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal16(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 18 */}
      {showSolutionModal18 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب نسبة هامش المساهمة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal18(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 إجمالي المبيعات = <span className="text-white font-bold">500,000 جنيه</span></div>
              <div>📉 التكاليف المتغيرة = <span className="text-white font-bold">310,000 جنيه</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-teal-400 font-bold">40,000 جنيه</span> <span className="text-xs text-slate-400">(ليس لها دور في حساب هذه النسبة)</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = المبيعات − التكاليف المتغيرة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  500,000 − 310,000 = 190,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نسبة هامش المساهمة
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  نسبة هامش المساهمة = (هامش المساهمة ÷ المبيعات) × 100
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-base font-bold border border-white/10">
                  (190,000 ÷ 500,000) × 100
                </div>
                <p className="text-xs text-slate-300 mb-2 font-mono text-center">
                  0.38 × 100
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 38%
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal18(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 19 */}
      {showSolutionModal19 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب نقطة التعادل بالوحدات</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal19(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">300,000 جنيه</span></div>
              <div>📈 هامش المساهمة للوحدة = <span className="text-white font-bold">72 جنيه</span></div>
              <div className="text-xs text-slate-400">(المبيعات بلغت مليون جنيه ولكن لا نحتاجها لحساب نقطة التعادل بالوحدات)</div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نطبق قانون نقطة التعادل بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300 font-bold">
                  نقطة التعادل (بالوحدات) = التكاليف الثابتة ÷ هامش المساهمة للوحدة
                </p>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> التعويض والحساب
                </h5>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  300,000 ÷ 72 = 4,166.67 وحدة
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  عند تقريب الكسر لأقرب وحدة صحيحة:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 4,167 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal19(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 20 */}
      {showSolutionModal20 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب صافي الدخل</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal20(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 المبيعات = <span className="text-white font-bold">1,000,000 جنيه</span></div>
              <div>📈 نسبة هامش المساهمة = <span className="text-white font-bold">36%</span></div>
              <div>📉 التكاليف الثابتة = <span className="text-white font-bold">300,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = المبيعات × نسبة هامش المساهمة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  1,000,000 × 36% = 360,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب صافي الدخل
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  صافي الدخل = هامش المساهمة − التكاليف الثابتة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  360,000 − 300,000
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 60,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal20(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 21 */}
      {showSolutionModal21 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب التكاليف المتغيرة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal21(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 المبيعات = <span className="text-white font-bold">1,000,000 جنيه</span></div>
              <div>📈 نسبة هامش المساهمة = <span className="text-white font-bold">36%</span></div>
              <div className="text-xs text-red-400 font-bold">⚠️ ملحوظة: التكاليف الثابتة (300 ألف جنيه) ليس لها أي استخدام في هذا السؤال.</div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = المبيعات × نسبة هامش المساهمة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  1,000,000 × 36% = 360,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب التكاليف المتغيرة
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  التكاليف المتغيرة = المبيعات − هامش المساهمة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  1,000,000 − 360,000
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 640,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal21(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 22 */}
      {showSolutionModal22 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب صافي الدخل</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal22(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>📦 عدد الوحدات المباعة = <span className="text-white font-bold">3,000 وحدة</span></div>
              <div>💵 سعر بيع الوحدة = <span className="text-white font-bold">500 جنيه</span></div>
              <div>📉 التكلفة المتغيرة للوحدة = <span className="text-white font-bold">350 جنيه</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">200,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة الإجمالي
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = (سعر بيع الوحدة − التكلفة المتغيرة للوحدة) × عدد الوحدات المباعة
                </p>
                <div className="bg-black/40 px-3 py-2 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-lg font-bold border border-white/5">
                  (500 − 350) × 3,000
                </div>
                <div className="bg-black/40 px-3 py-2 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-black border border-white/5">
                  150 × 3,000 = 450,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب صافي الدخل
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  صافي الدخل = هامش المساهمة − التكاليف الثابتة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  450,000 − 200,000
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 250,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal22(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 23 */}
      {showSolutionModal23 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب قيمة مبيعات التعادل</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal23(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>💵 سعر بيع الوحدة = <span className="text-white font-bold">500 جنيه</span></div>
              <div>📉 التكلفة المتغيرة للوحدة = <span className="text-white font-bold">350 جنيه</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">200,000 جنيه</span></div>
              <div className="text-xs text-red-400 font-bold">⚠️ ملحوظة: عدد الوحدات المباعة (3,000 وحدة) ليس له أي استخدام في هذا السؤال لأن المطلوب قيمة مبيعات التعادل وليس الربح أو المبيعات الفعلية.</div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة للوحدة = سعر البيع − التكلفة المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  500 − 350 = 150 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نسبة هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نسبة هامش المساهمة = هامش المساهمة للوحدة ÷ سعر البيع
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  150 ÷ 500 = 0.30 (أي 30%)
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب قيمة مبيعات التعادل
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  قيمة مبيعات التعادل = التكاليف الثابتة ÷ نسبة هامش المساهمة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  200,000 ÷ 0.30 = 666,666.67 جنيه
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  عند تقريب المبلغ لأقرب جنيه صحيح:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 666,667 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal23(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 24 */}
      {showSolutionModal24 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب نقطة التعادل بالوحدات</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal24(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>💵 سعر بيع الوحدة = <span className="text-white font-bold">500 جنيه</span></div>
              <div>📉 التكلفة المتغيرة للوحدة = <span className="text-white font-bold">350 جنيه</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">200,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة للوحدة = سعر البيع − التكلفة المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  500 − 350 = 150 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نقطة التعادل بالوحدات
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  نقطة التعادل (وحدات) = التكاليف الثابتة ÷ هامش المساهمة للوحدة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  200,000 ÷ 150 = 1,333.33 وحدة
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  عند تقريب الكسر لأقرب وحدة صحيحة:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 1,333 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal24(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 25 */}
      {showSolutionModal25 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب قيمة المبيعات المستهدفة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal25(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">300,000 جنيه</span></div>
              <div>📈 نسبة هامش المساهمة = <span className="text-white font-bold">36%</span></div>
              <div>🎯 صافي الدخل المستهدف = <span className="text-white font-bold">200,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نجمع التكاليف الثابتة والدخل المستهدف
                </h5>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  300,000 + 200,000 = 500,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب المبيعات المطلوبة بالقيمة
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  المبيعات المطلوبة = إجمالي البسط ÷ نسبة هامش المساهمة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  500,000 ÷ 36% = 1,388,888.89 جنيه
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  عند تقريب المبلغ لأقرب جنيه صحيح:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 1,388,889 جنيه ✅
                </div>
              </div>
            </div>

            {/* Note / ملحوظة */}
            <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl mt-5 text-slate-300 text-xs leading-relaxed">
              <strong className="text-amber-400 block mb-1">💡 ملحوظة هامة:</strong>
              في مسائل "الدخل المستهدف" تذكر دائمًا القانون: 
              <br />
              <span className="font-bold underline">المبيعات المطلوبة = (التكاليف الثابتة + الربح المستهدف) ÷ نسبة هامش المساهمة</span>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal25(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 26 */}
      {showSolutionModal26 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب نسبة هامش الأمان</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal26(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 قيمة المبيعات الفعليّة = <span className="text-white font-bold">2,000,000 جنيه</span></div>
              <div>💵 سعر بيع الوحدة = <span className="text-white font-bold">20 جنيه</span></div>
              <div>📉 حجم التعادل = <span className="text-white font-bold">80,000 وحدة</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب المبيعات الفعلية بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات بالوحدات = قيمة المبيعات ÷ سعر بيع الوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  2,000,000 ÷ 20 = 100,000 وحدة
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب هامش الأمان بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش الأمان بالوحدات = المبيعات الفعلية بالوحدات − حجم مبيعات التعادل
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  100,000 − 80,000 = 20,000 وحدة
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب نسبة هامش الأمان
                </h5>
                <p className="text-xs text-slate-300 mb-2 font-mono">
                  نسبة هامش الأمان = (هامش الأمان بالوحدات ÷ المبيعات الفعلية بالوحدات) × 100
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  (20,000 ÷ 100,000) × 100 = 20%
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 20% ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal26(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 27 */}
      {showSolutionModal27 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب هامش الأمان بالقيمة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal27(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 إجمالي المبيعات = <span className="text-white font-bold">1,000,000 جنيه (5,000 وحدة)</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">300,000 جنيه</span></div>
              <div>💵 هامش المساهمة للوحدة = <span className="text-white font-bold">80 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب نقطة التعادل بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نقطة التعادل = التكاليف الثابتة ÷ هامش المساهمة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  300,000 ÷ 80 = 3,750 وحدة
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب سعر بيع الوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات = 5,000 وحدة بقيمة 1,000,000 جنيه
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  1,000,000 ÷ 5,000 = 200 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب مبيعات التعادل بالقيمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  مبيعات التعادل بالقيمة = نقطة التعادل (بالوحدات) × سعر بيع الوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  3,750 × 200 = 750,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">4️⃣</span> نحسب هامش الأمان بالقيمة
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  هامش الأمان بالقيمة = المبيعات الفعلية − مبيعات التعادل
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  1,000,000 − 750,000
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 250,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal27(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 31 */}
      {showSolutionModal31 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب حجم التعادل بالوحدات</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal31(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">60,000 جنيه</span></div>
              <div>💵 سعر البيع للوحدة = <span className="text-white font-bold">20 جنيه</span></div>
              <div>📈 نسبة هامش المساهمة = <span className="text-white font-bold">40%</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة للوحدة = سعر البيع × نسبة هامش المساهمة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  20 × 40% = 20 × 0.40 = 8 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نقطة التعادل بالوحدات
                </h5>
                <p className="text-xs text-slate-300 mb-2 font-mono">
                  نقطة التعادل بالوحدات = التكاليف الثابتة ÷ هامش المساهمة للوحدة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  60,000 ÷ 8
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 7,500 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal31(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 33 */}
      {showSolutionModal33 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب الأثر على هامش المساهمة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal33(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات والافتراضات:</h5>
              <div>📉 نسبة التكاليف المتغيرة = <span className="text-white font-bold">60% من المبيعات</span></div>
              <div>⚡ تم زيادة أسعار البيع بنسبة = <span className="text-white font-bold">10%</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">لم تتغير</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نسبة هامش المساهمة قبل الزيادة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نسبة هامش المساهمة = 100% − نسبة التكاليف المتغيرة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  100% − 60% = 40%
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> افتراض مبيعات للتوضيح
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نفترض أن قيمة المبيعات الأصلية كانت 100 جنيه:<br />
                  • التكاليف المتغيرة تبلغ = 60 جنيه<br />
                  • هامش المساهمة الأصلي = 40 جنيه
                </p>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> بعد زيادة السعر بنسبة %10
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات الجديدة = 110 جنيه (زيادة 10%)<br />
                  التكاليف المتغيرة تظل ثابتة = 60 جنيه<br />
                  • هامش المساهمة الجديد = 110 − 60 = 50 جنيه
                </p>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">4️⃣</span> حساب نسبة التغيّر (الزيادة)
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  الزيادة في الهامش = 50 − 40 = 10 جنيه<br />
                  نسبة الزيادة = (الزيادة ÷ الهامش الأصلي) × 100
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  (10 ÷ 40) × 100 = 25%
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = زيادة بنسبة 25% ✅
                </div>
              </div>
            </div>

            {/* Note / ملحوظة */}
            <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl mt-5 text-slate-300 text-xs leading-relaxed">
              <strong className="text-amber-400 block mb-1">💡 ملحوظة هامّة:</strong>
              عند زيادة سعر البيع بنسبة 10% مع بقاء التكاليف ثابتة، يرتفع هامش المساهمة بمعدل أسرع بكثير (بنسبة 25%) نظرًا للرافعة التشغيلية وتركيز الأثر الإيجابي مباشرة في الهامش.
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal33(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 34 */}
      {showSolutionModal34 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب عدد الوحدات المطلوبة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات للوصول للهدف المخطط من حجم المبيعات</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal34(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>💵 سعر بيع الوحدة = <span className="text-white font-bold">130 جنيه</span></div>
              <div>📦 المواد المباشرة = <span className="text-white font-bold">22 جنيه</span></div>
              <div>👥 العمالة المباشرة = <span className="text-white font-bold">15 جنيه</span></div>
              <div>⚡ تكاليف متغيرة صناعية = <span className="text-white font-bold">10 جنيه</span></div>
              <div>🔗 تكاليف مباشرة أخرى = <span className="text-white font-bold">3 جنيه</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">1,600,000 جنيه</span></div>
              <div>🎯 الربح المطلوب = <span className="text-white font-bold">250,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب إجمالي التكاليف المتغيرة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  إجمالي التكاليف المتغيرة للوحدة = المواد المباشرة + العمالة المباشرة + التكاليف المتغيرة الصناعية + التكاليف المباشرة الأخرى
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  22 + 15 + 10 + 3 = 50 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  هامش المساهمة للوحدة = سعر البيع − التكاليف المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  130 − 50 = 80 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب عدد الوحدات اللازمة لتحقيق الربح
                </h5>
                <p className="text-xs text-slate-300 mb-2 font-mono">
                  عدد الوحدات = (التكاليف الثابتة + الربح المطلوب) ÷ هامش المساهمة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-lg md:text-xl font-bold border border-white/10">
                  (1,600,000 + 250,000) ÷ 80 = 1,850,000 ÷ 80
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 23,125 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal34(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 42 */}
      {showSolutionModal42 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات قرار المعالجة أو البيع</h3>
                  <p className="text-[11px] text-slate-400">تحليل التفاضل المالي للوصول لأقصى ربحية ممكنة</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal42(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>📦 حجم الإنتاج الحالي = <span className="text-white font-bold">1,000 كجم</span></div>
              <div>💵 سعر البيع الحالي = <span className="text-white font-bold">10 جنيه / كجم</span></div>
              <div>⚡ سعر البيع بعد المعالجة = <span className="text-white font-bold">13 جنيه / كجم</span></div>
              <div>🛠️ تكلفة المعالجة الإضافية = <span className="text-white font-bold">2,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب الإيراد الإضافي من المعالجة
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  الإيراد الإضافي = (سعر البيع بعد المعالجة − سعر البيع الحالي) × حجم الإنتاج
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  (13 − 10) × 1,000 = 3 × 1,000 = 3,000 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نقارن الإيراد الإضافي مع التكلفة الإضافية
                </h5>
                <p className="leading-relaxed text-slate-300">
                  • الإيراد الإضافي = 3,000 جنيه<br />
                  • التكلفة الإضافية = 2,000 جنيه
                </p>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب صافي مكسب المعالجة الإضافية
                </h5>
                <p className="text-xs text-slate-300 mb-2 font-mono">
                  صافي المكسب = الإيراد الإضافي − التكلفة الإضافية
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  3,000 − 2,000 = 1,000 جنيه
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-lg md:text-xl border border-emerald-500/30">
                  تتم المعالجة الإضافية، لأن الشركة ستحقق ربحًا إضافيًا قدره 1000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal42(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 43 */}
      {showSolutionModal43 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">الحد الأقصى لسعر الشراء الخارجي</h3>
                  <p className="text-[11px] text-slate-400">تحليل التكلفة القابلة للتجنب لتحديد سعر الشراء العادل</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal43(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>📦 حجم الاحتياج = <span className="text-white font-bold">60,000 قرص مدمج</span></div>
              <div>💵 التكاليف المتغيرة التي يمكن تجنبها = <span className="text-white font-bold">29,000 جنيه</span></div>
              <div>🏢 توفير بالتكاليف الثابتة غير المباشرة = <span className="text-white font-bold">4,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> تحديد إجمالي التكاليف الموفرة (القابلة للتجنب)
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  إجمالي التكاليف التي يتم تجنبها في حال الشراء الخارجي = التكاليف المتغيرة + التوفير في التكاليف الثابتة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  29,000 + 4,000 = 33,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> تحديد الحد الأقصى لسعر الشراء الإجمالي
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  يجب ألا يتعدى سعر الشراء من الخارج إجمالي التكاليف التي يتم توفيرها بالشركة حتى لا تزيد التكاليف الإجمالية.
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  🎯 الحد الأقصى = 33,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal43(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 44 */}
      {showSolutionModal44 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">الحد الأقصى مع فرصة بديلة</h3>
                  <p className="text-[11px] text-slate-400">إدخال تكلفة الفرصة البديلة في تحليل الصنع أو الشراء</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal44(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>🏢 توفير التكاليف الثابتة = <span className="text-white font-bold">0 جنيه (لا يمكن خفضها)</span></div>
              <div>🌱 هامش ربح المنتج البديل الجديد = <span className="text-white font-bold">4,000 جنيه</span></div>
              <div>💵 تكاليف تصنيع متغيرة يتم تجنبها = <span className="text-white font-bold">28,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> فهم فكرة البديل (منفعة الفرصة البديلة)
                </h5>
                <p className="leading-relaxed text-slate-300 text-xs">
                  عند شراء المنتج من الخارج، ستتاح للشركة إمكانية استغلال الطاقة الإنتاجية الشاغرة لإنتاج منتج آخر يدر عليها هامش ربح إضافي تبلغ قيمته <span className="text-emerald-400 font-bold">4,000 جنيه</span>. هذا يعتبر ميزة ومنفعة إضافية من الشراء الخارجي.
                </p>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> تجميع إجمالي المنافع والتكاليف الملائمة القابلة للتجنب
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  الحد الأقصى لسعر الشراء = التكاليف القابلة للتجنب + منفعة الفرصة البديلة (المنتج البديل)
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  28,000 + 4,000 = 32,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> اتخاذ القرار النهائي
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  الحد الأقصى المقبول لسعر الشراء من الخارج هو:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  🎯 32,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal44(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 57 */}
      {showSolutionModal57 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب عدد الوحدات المصنعة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات لمعرفة كمية المنتجات التي تم تصنيعها</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal57(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>📦 مخزون أول يناير = <span className="text-white font-bold">46,000 وحدة مواد خام</span></div>
              <div>🛒 المشتريات خلال يناير = <span className="text-white font-bold">185,000 وحدة مواد خام</span></div>
              <div>📦 مخزون آخر يناير = <span className="text-white font-bold">51,000 وحدة مواد خام</span></div>
              <div>📐 احتياج المنتج النهائي = <span className="text-white font-bold">4 وحدات مواد خام للوحدة</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب المواد المستخدمة في الإنتاج
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  المواد المستخدمة = مخزون أول المدة + المشتريات − مخزون آخر المدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  46,000 + 185,000 − 51,000 = 180,000 وحدة مواد خام
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب عدد الوحدات المنتجة (التي تم تصنيعها)
                </h5>
                <p className="text-xs text-slate-300 mb-2 font-mono">
                  عدد الوحدات المنتجة = المواد المستخدمة ÷ احتياج المنتج الواحد
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  180,000 ÷ 4
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 45,000 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal57(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default ExamPaper;
