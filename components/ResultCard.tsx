import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ExamResult, Question } from '../types';
import { hasParts, partsAnswerSummary, QuestionPartsReadOnly } from './QuestionParts';
import ConfettiBurst from './ConfettiBurst';
import Glossy3DObject from './Glossy3DObject';
import { AccordionReveal } from './MotionPrimitives';
import { prefersReducedMotion } from '../utils/motion';
import QuestionReportSheet from './QuestionReportSheet';
import './exam-motion.css';

interface ResultCardProps {
  result: ExamResult;
  onRestart: () => void;
  onStartMistakesExam: () => void;
  isMistakesExam?: boolean;
  mistakesPoolCount?: number;
  /** Every question of the exam, so a student can report any one of them. */
  examQuestions?: Question[];
}

/** The section a question was shown in, for the report the admin reads. */
function sectionTitleFor(question: Question): string {
  if (question.type === 'MCQ') return 'أسئلة الاختيار من متعدد';
  if (question.type === 'TF') return 'أسئلة الصواب والخطأ';
  return 'الأسئلة المقالية';
}

const SOUNDS = {
  WIN: "https://res.cloudinary.com/dcj7z3sey/video/upload/v1768332488/7324310987_tk_tcdqm3.mp3",
  LOSE: "https://res.cloudinary.com/dcj7z3sey/video/upload/v1768331203/Sad_Romance_sfioad.mp3",
  COUNTING: "https://res.cloudinary.com/dcj7z3sey/video/upload/v1768331048/Digital_counting_ad3jla.mp3"
};

const ResultCard: React.FC<ResultCardProps> = ({
  result,
  onRestart,
  onStartMistakesExam,
  isMistakesExam = false,
  mistakesPoolCount = 0,
  examQuestions = [],
}) => {
  const [displayScore, setDisplayScore] = useState(0);
  const [countingDone, setCountingDone] = useState(false);
  const actualPercentage = Math.round((result.totalScore / result.maxScore) * 100) || 0;
  const retryAllMistakesCount = mistakesPoolCount > 0 ? mistakesPoolCount : result.maxScore;

  const countingAudioRef = useRef<HTMLAudioElement | null>(null);
  const resultAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    countingAudioRef.current = new Audio(SOUNDS.COUNTING);
    countingAudioRef.current.loop = true;

    const finalSoundUrl = actualPercentage > 50 ? SOUNDS.WIN : SOUNDS.LOSE;
    resultAudioRef.current = new Audio(finalSoundUrl);
    resultAudioRef.current.volume = 0.8;

    return () => {
      if (countingAudioRef.current) {
        countingAudioRef.current.pause();
        countingAudioRef.current.currentTime = 0;
      }
      if (resultAudioRef.current) {
        resultAudioRef.current.pause();
        resultAudioRef.current.currentTime = 0;
      }
    };
  }, [actualPercentage]);

  useEffect(() => {
    let start = 0;
    const end = actualPercentage;
    setCountingDone(false);

    if (countingAudioRef.current) {
      countingAudioRef.current.play().catch(() => {});
    }

    if (end === 0 || prefersReducedMotion()) {
      setDisplayScore(end);
      setCountingDone(true);
      if (countingAudioRef.current) countingAudioRef.current.pause();
      if (resultAudioRef.current) resultAudioRef.current.play().catch(() => {});
      return;
    }

    // 18. Grade Gauge Reveal: 850ms sweep with slight overshoot settling flat
    const totalDuration = 800;
    const startTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / totalDuration);
      // Slight overshoot around t=0.82 then settle cleanly at 1.0
      const eased = 1 - Math.pow(1 - t, 3); // slows down at the end
      const current = Math.max(0, Math.min(100, Math.round(end * eased)));
      setDisplayScore(t >= 1 ? end : current);

      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setCountingDone(true);
        if (countingAudioRef.current) {
          countingAudioRef.current.pause();
          countingAudioRef.current.currentTime = 0;
        }
        if (resultAudioRef.current) {
          resultAudioRef.current.play().catch(e => console.warn("Audio blocked", e));
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [actualPercentage]);

  const getMoodConfig = (p: number) => {
    if (p >= 90) return {
      objectType: 'trophy' as const,
      title: "عبقري!",
      msg: "دماغك ألماظ.. استمر على المستوى الأسطوري ده!",
      ringStroke: "#FF4B4B",
    };
    if (p >= 75) return {
      objectType: 'crown' as const,
      title: "يا جامد!",
      msg: "أداء عالي جداً.. فاضل تكّة بسيطة وتبقى التوب.",
      ringStroke: "#FF4B4B",
    };
    if (p >= 50) return {
      objectType: 'star' as const,
      title: "مش بطال",
      msg: "عدّيت المرحلة بنجاح.. بس محتاج تركيز أكتر المرة الجاية.",
      ringStroke: "#D90D0D",
    };
    if (p >= 30) return {
      objectType: 'target' as const,
      title: "محتاج تذاكر",
      msg: "البداية مش موفقة، بس تقدر تمتحن على أخطائك وتعوّض فوراً.",
      ringStroke: "#D90D0D",
    };
    return {
      objectType: 'shield' as const,
      title: "لسه بتسخّن",
      msg: "النتيجة محتاجة مراجعة، راجع بنك الأسئلة وجرّب تاني!",
      ringStroke: "#8A0A0A",
    };
  };

  const mood = getMoodConfig(actualPercentage);
  const [showMistakes, setShowMistakes] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);
  // «بلّغ عن سؤال» from the results page: pick a question, then the same report
  // sheet the exam uses.
  const [showReportPicker, setShowReportPicker] = useState(false);
  const [reportQuestion, setReportQuestion] = useState<Question | null>(null);
  const [reportedIds, setReportedIds] = useState<string[]>([]);

  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (actualPercentage / 100) * circumference;

  return (
    <div className="w-full max-w-2xl mx-auto animate-pop-spring text-right py-2 sm:py-4 px-1 sm:px-2 pb-safe">
      <ConfettiBurst
        active={countingDone && result.isPassed && !prefersReducedMotion()}
        fade={0.0145}
      />

      {/* Mistakes Modal (Mobile Bottom Sheet / Desktop Modal) */}
      {showMistakes &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#0D0102]/90 backdrop-blur-md animate-fade-in">
            <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[88dvh] sm:max-h-[85vh] overflow-hidden flex flex-col shadow-2xl animate-sheet-up sm:animate-card-3d-in pb-safe sm:pb-0">
              <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#2A0306]/90">
                <span className="w-12 h-1.5 rounded-full bg-[#FF4B4B]/45" />
              </div>
              <div className="p-4 sm:p-6 border-b border-[#FF4B4B]/25 flex justify-between items-center bg-[#2A0306]/90">
                <h3 className="text-lg sm:text-2xl font-black text-white flex items-center gap-2.5">
                  <span className="text-[#FF4B4B]">✦</span>
                  <span>أخطاء وقعت فيها ({result.details.wrongCount})</span>
                </h3>
                <button
                  onClick={() => setShowMistakes(false)}
                  className="touch-press p-2 sm:p-2.5 bg-[#0D0102]/70 hover:bg-[#D90D0D] border border-[#FF4B4B]/30 rounded-2xl text-white transition-all cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 sm:space-y-4 text-right custom-scrollbar">
                {result.details.wrongQuestions && result.details.wrongQuestions.length > 0 ? (
                  result.details.wrongQuestions.map((wq, idx) => (
                    <div key={idx} style={{ '--n': idx } as React.CSSProperties} className={`${idx < 6 ? 'xm-row' : ''} bg-[#2A0306]/65 rounded-2xl p-4 sm:p-5 border border-[#FF4B4B]/25`}>
                      <div className="flex gap-3 mb-3 items-start">
                        <span className="bg-[#F4F0F0] text-[#8A0A0A] w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center font-black shrink-0 text-xs sm:text-sm">
                          {idx + 1}
                        </span>
                        <p className="text-sm sm:text-base text-white font-bold leading-relaxed">{wq.question.text || wq.question.context}</p>
                      </div>

                      {hasParts(wq.question) && (
                        <div className="pr-9 sm:pr-11 mb-3">
                          <QuestionPartsReadOnly question={wq.question} answer={wq.userAnswer} showKey />
                        </div>
                      )}

                      <div className="grid gap-2 sm:gap-2.5 pr-9 sm:pr-11">
                        <div className="flex items-center gap-2 text-[#FF4B4B] font-bold bg-[#0D0102]/75 p-2.5 sm:p-3 rounded-xl border border-[#FF4B4B]/35 text-xs sm:text-sm">
                          <span>✕ إجابتك:</span>
                          <span>
                            {hasParts(wq.question)
                              ? partsAnswerSummary(wq.question, wq.userAnswer)
                              : wq.userAnswer === 'TIMEOUT'
                              ? 'انتهى الوقت'
                              : !wq.userAnswer
                                ? 'لم يتم الإجابة'
                                : wq.question.type === 'TF'
                                  ? (wq.userAnswer === 'true' ? 'صح' : 'خطأ')
                                  : (wq.question.options ? wq.question.options[parseInt(wq.userAnswer)] : wq.userAnswer)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[#8A0A0A] font-black bg-[#F4F0F0] p-2.5 sm:p-3 rounded-xl text-xs sm:text-sm">
                          <span>✓ الصح:</span>
                          <span>
                            {hasParts(wq.question)
                              ? partsAnswerSummary(wq.question, wq.question.correctAnswer)
                              : wq.question.type === 'TF'
                              ? (wq.question.correctAnswer === 'true' ? 'صح' : 'خطأ')
                              : (wq.question.options ? wq.question.options[parseInt(wq.question.correctAnswer)] : wq.question.correctAnswer)}
                          </span>
                        </div>
                      </div>

                      {/* Reporting a question right from the review list */}
                      <div className="pr-9 sm:pr-11 pt-2 flex justify-end">
                        {reportedIds.includes(wq.question.id) ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300/90">
                            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                            <span>وصلنا بلاغك عن السؤال ده</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setReportQuestion(wq.question)}
                            className="touch-press inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#D9C2C2]/70 hover:text-[#FF8D8D] hover:bg-white/[0.04] border border-transparent hover:border-[#FF4B4B]/25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                              <line x1="4" x2="4" y1="22" y2="15" />
                            </svg>
                            <span>السؤال ده غلط؟</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-12">
                    <div className="w-20 h-20 mx-auto mb-3">
                      <Glossy3DObject type="trophy" className="w-full h-full" />
                    </div>
                    <p className="text-xl font-black text-white">ماشاء الله.. مفيش أي أخطاء!</p>
                  </div>
                )}
              </div>

              <div className="p-3.5 sm:p-4 border-t border-[#FF4B4B]/20 bg-[#2A0306]/90">
                <button
                  onClick={() => setShowMistakes(false)}
                  className="touch-press main-cta-btn shine-sweep w-full py-3.5 text-base sm:text-lg cursor-pointer"
                >
                  تمام، فهمت
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Report picker: every question of the exam, so any one can be reported */}
      {showReportPicker &&
        createPortal(
          <div
            className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#0D0102]/90 backdrop-blur-md animate-fade-in text-right"
            dir="rtl"
            role="presentation"
            onClick={() => setShowReportPicker(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="report-picker-title"
              className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[88dvh] sm:max-h-[85vh] overflow-hidden flex flex-col shadow-2xl animate-sheet-up sm:animate-card-3d-in pb-safe sm:pb-0"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#2A0306]/90">
                <span className="w-12 h-1.5 rounded-full bg-[#FF4B4B]/45" />
              </div>
              <div className="p-4 sm:p-6 border-b border-[#FF4B4B]/25 flex justify-between items-center gap-3 bg-[#2A0306]/90">
                <div className="space-y-1">
                  <h3 id="report-picker-title" className="text-lg sm:text-2xl font-black text-white flex items-center gap-2.5">
                    <span className="text-[#FF4B4B] inline-flex">
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                      <line x1="4" x2="4" y1="22" y2="15" />
                    </svg>
                    </span>
                    <span>بلّغ عن سؤال</span>
                  </h3>
                  <p className="text-[11px] sm:text-xs font-bold text-[#E8D6D6]/70">
                    اختار السؤال اللي فيه غلط، والبلاغ بيوصل للإدارة على طول.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="إغلاق"
                  onClick={() => setShowReportPicker(false)}
                  className="touch-press p-2 sm:p-2.5 bg-[#0D0102]/70 hover:bg-[#D90D0D] border border-[#FF4B4B]/30 rounded-2xl text-white transition-all cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 custom-scrollbar">
                {examQuestions.length === 0 ? (
                  <p className="text-center text-xs font-bold text-[#E8D6D6]/70 py-10">
                    مفيش أسئلة متسجلة للامتحان ده.
                  </p>
                ) : (
                  examQuestions.map((question, idx) => {
                    const wasWrong = Boolean(
                      result.details.wrongQuestions?.some((item) => item.question.id === question.id)
                    );
                    const alreadyReported = reportedIds.includes(question.id);
                    return (
                      <button
                        key={`${question.id}-${idx}`}
                        type="button"
                        onClick={() => {
                          setReportQuestion(question);
                          setShowReportPicker(false);
                        }}
                        className="touch-press w-full text-right bg-[#2A0306]/65 hover:bg-[#2A0306] rounded-2xl p-3 sm:p-3.5 border border-[#FF4B4B]/25 hover:border-[#FF4B4B]/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="bg-[#F4F0F0] text-[#8A0A0A] w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center font-black shrink-0 text-xs sm:text-sm">
                            {idx + 1}
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-white leading-relaxed line-clamp-2 flex-1">
                            {question.text || question.context || '—'}
                          </span>
                          <span className="shrink-0 text-[10px] font-black">
                            {alreadyReported ? (
                              <span className="text-emerald-300">وصلنا بلاغك ✓</span>
                            ) : (
                              <span className="text-[#FF8D8D]">بلّغ ←</span>
                            )}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2 pr-9 sm:pr-10">
                          <span className="px-1.5 py-0.5 rounded bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-[10px] font-bold text-[#E8D6D6]/80">
                            {sectionTitleFor(question)}
                          </span>
                          {wasWrong && (
                            <span className="px-1.5 py-0.5 rounded bg-[#D90D0D]/30 border border-[#FF4B4B]/30 text-[10px] font-bold text-white">
                              إجابتك غلط
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      <QuestionReportSheet
        open={Boolean(reportQuestion)}
        question={reportQuestion}
        sectionTitle={reportQuestion ? sectionTitleFor(reportQuestion) : ''}
        source="results"
        onClose={() => setReportQuestion(null)}
        onReported={(questionId) =>
          setReportedIds((prev) => (prev.includes(questionId) ? prev : [...prev, questionId]))
        }
      />

      {/* Main Result Card */}
      <div className="xm-land red-glass-panel holo-border rounded-2xl p-5 sm:p-8 md:p-10 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full blur-[95px] opacity-55"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, transparent 72%)' }}
        />

        <div className="relative z-10 flex flex-col items-center text-center">
          {/* Glossy 3D Trophy / Emblem */}
          <div className="w-24 h-24 sm:w-28 sm:h-28 mb-2 animate-float-slow">
            <Glossy3DObject type={mood.objectType} className="w-full h-full" />
          </div>

          <p className="text-xs sm:text-sm font-medium text-[#E8D6D6]">نتيجة الامتحان</p>
          <h2 className="text-3xl sm:text-4xl font-black mb-1 text-white">
            <span className="red-glow-underline">{mood.title}</span>
          </h2>
          <p className={`text-[#E8D6D6] font-medium text-xs sm:text-sm md:text-base max-w-md mt-2 mb-6 ${result.isPassed ? '' : 'xm-fade'}`}>
            {mood.msg}
          </p>
          {isMistakesExam && result.details.wrongCount > 0 && (
            <div className="mb-5 px-4 py-2.5 rounded-2xl bg-[#2A0306]/85 border border-[#FF4B4B]/40 text-xs sm:text-sm font-bold text-[#E8D6D6] max-w-md">
              محتاج تجيب <span className="text-white font-black">100%</span> في امتحان الأخطاء — الإعادة هتمتحنك في كل أخطائك ({retryAllMistakesCount} سؤال) مع بعض من جديد.
            </div>
          )}

          {/* 18. Grade Gauge Reveal (10% ticks + red->amber->green band + 850ms sweep) */}
          <div className="relative w-40 h-40 sm:w-52 sm:h-52 flex items-center justify-center mb-5 sm:mb-6">
            <svg className="w-36 h-36 sm:w-48 sm:h-48 -rotate-90 drop-shadow-[0_0_24px_rgba(255,75,75,0.35)]" viewBox="0 0 200 200">
              <circle
                cx="100"
                cy="100"
                r={radius}
                stroke="rgba(255, 255, 255, 0.12)"
                strokeWidth="14"
                fill="rgba(13, 1, 2, 0.78)"
              />
              {/* 10% mark ticks around the gauge */}
              {Array.from({ length: 10 }).map((_, idx) => {
                const angle = (idx * 36 * Math.PI) / 180;
                const x1 = 100 + Math.cos(angle) * (radius - 10);
                const y1 = 100 + Math.sin(angle) * (radius - 10);
                const x2 = 100 + Math.cos(angle) * (radius + 10);
                const y2 = 100 + Math.sin(angle) * (radius + 10);
                return (
                  <line
                    key={idx}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="rgba(255, 255, 255, 0.28)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                );
              })}
              <circle
                cx="100"
                cy="100"
                r={radius}
                stroke={
                  actualPercentage > 75
                    ? '#10B981'
                    : actualPercentage >= 50
                    ? '#F59E0B'
                    : '#FF4B4B'
                }
                strokeWidth="14"
                strokeLinecap="round"
                fill="transparent"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="xm-arc"
                style={{ '--xm-from': circumference } as React.CSSProperties}
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="flex items-baseline gap-0.5">
                <span className="text-4xl sm:text-5xl md:text-6xl font-black text-white tracking-tight">
                  {displayScore}
                </span>
                <span className="text-xl sm:text-2xl font-black text-[#FF4B4B]">%</span>
              </div>
              <span className="text-[10px] sm:text-[11px] font-bold text-[#E8D6D6]/80 mt-0.5 sm:mt-1">
                {result.totalScore} من {result.maxScore}
              </span>
            </div>
          </div>

          {/* Linear Progress Thermometer */}
          <div className="w-full max-w-md mb-5 sm:mb-7">
            <div className="relative w-full h-3 sm:h-3.5 bg-[#0D0102] rounded-full overflow-hidden border border-[#FF4B4B]/30">
              <div
                className="h-full bg-gradient-to-r from-[#8A0A0A] via-[#D90D0D] to-[#FF4B4B] rounded-full transition-all duration-300 shadow-[0_0_14px_#FF4B4B]"
                style={{ width: `${displayScore}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-bold text-[#E8D6D6]/65 mt-1.5 px-1">
              <span>0%</span>
              <span>النجاح 50%</span>
              <span>100%</span>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="xm-counts grid grid-cols-3 gap-2.5 sm:gap-3 w-full mb-6 sm:mb-8">
            <div style={{ '--i': 0 } as React.CSSProperties} className="bg-[#F4F0F0] rounded-2xl p-3 sm:p-4 flex flex-col items-center shadow-lg">
              <span className="text-xl sm:text-3xl font-black text-[#8A0A0A]">{result.details.correctCount}</span>
              <span className="text-[10px] sm:text-[11px] font-black text-[#8A0A0A] mt-0.5">إجابة صح ✓</span>
            </div>
            <div style={{ '--i': 1 } as React.CSSProperties} className="bg-[#2A0306]/85 border border-[#FF4B4B]/40 rounded-2xl p-3 sm:p-4 flex flex-col items-center">
              <span className="text-xl sm:text-3xl font-black text-[#FF4B4B]">{result.details.wrongCount}</span>
              <span className="text-[10px] sm:text-[11px] font-bold text-[#E8D6D6] mt-0.5">إجابة غلط ✕</span>
            </div>
            <div style={{ '--i': 2 } as React.CSSProperties} className="bg-[#6E0508]/50 border border-[#FF4B4B]/35 rounded-2xl p-3 sm:p-4 flex flex-col items-center">
              <span className="text-xl sm:text-3xl font-black text-white">{result.maxScore}</span>
              <span className="text-[10px] sm:text-[11px] font-bold text-[#E8D6D6] mt-0.5">الكلية ✦</span>
            </div>
          </div>

          {/* Accordion Reveal: Quick Performance Breakdown */}
          <div className="w-full mb-5 text-right">
            <button
              type="button"
              onClick={() => setShowBreakdown((v) => !v)}
              aria-expanded={showBreakdown}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#2A0306]/70 border border-[#FF4B4B]/25 text-xs font-black text-[#E8D6D6] hover:text-white cursor-pointer transition-colors"
            >
              <span>ملخص الأداء التفصيلي</span>
              <span className={`transition-transform duration-200 ${showBreakdown ? 'rotate-180' : ''}`}>▾</span>
            </button>
            <AccordionReveal open={showBreakdown}>
              <div className="mt-2 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/20 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#E8D6D6]/75">نسبة الدقة</span>
                  <span className="font-black text-white tabular-nums">{actualPercentage}% ({result.details.correctCount} من {result.maxScore})</span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden" dir="ltr">
                  <div
                    className={`h-full rounded-full ${actualPercentage >= 80 ? 'bg-emerald-400' : actualPercentage >= 50 ? 'bg-amber-400' : 'bg-[#FF4B4B]'}`}
                    style={{ width: `${actualPercentage}%` }}
                  />
                </div>
                {result.details.wrongCount > 0 && (
                  <p className="text-[11px] text-[#E8D6D6]/80">
                    لديك {result.details.wrongCount} أسئلة تحتاج مراجعة — يمكنك عرضها كاملة أو إعادة امتحان أخطائك.
                  </p>
                )}
              </div>
            </AccordionReveal>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col gap-3 sm:gap-3.5 w-full">
            {result.details.wrongCount > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
                <button
                  onClick={onStartMistakesExam}
                  className="touch-press main-cta-btn shine-sweep shine-auto py-3.5 sm:py-4 px-3 sm:px-6 text-sm sm:text-lg flex justify-center items-center gap-1.5 sm:gap-2 cursor-pointer"
                >
                  <span>
                    {isMistakesExam
                      ? `أعد أخطائك كلها (${retryAllMistakesCount})`
                      : 'امتحن أخطائك'}
                  </span>
                  <span>←</span>
                </button>
                <button
                  onClick={() => setShowMistakes(true)}
                  className="touch-press py-3.5 sm:py-4 px-3 sm:px-6 rounded-2xl neon-glow-btn-primary shine-sweep font-black text-sm sm:text-lg flex justify-center items-center gap-1.5 sm:gap-2 cursor-pointer"
                >
                  <span>عرض أخطائك</span>
                  <span>✕</span>
                </button>
              </div>
            )}

            {examQuestions.length > 0 && (
              <button
                onClick={() => setShowReportPicker(true)}
                className="touch-press py-3 px-6 rounded-2xl bg-[#2A0306]/60 hover:bg-[#6E0508]/50 border border-[#FF4B4B]/25 text-[#E8D6D6] hover:text-white font-black text-sm sm:text-base transition-all flex justify-center items-center gap-2 w-full cursor-pointer"
              >
                <span className="inline-flex text-[#FF8D8D]">
                  <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                      <line x1="4" x2="4" y1="22" y2="15" />
                    </svg>
                </span>
                <span>بلّغ عن سؤال في الامتحان</span>
              </button>
            )}

            <button
              onClick={onRestart}
              className="touch-press py-3.5 sm:py-4 px-6 rounded-2xl bg-[#2A0306]/75 hover:bg-[#6E0508]/60 border border-[#FF4B4B]/35 text-white font-black text-base sm:text-lg transition-all flex justify-center items-center gap-2.5 group w-full cursor-pointer"
            >
              <span>نجرّب تاني؟</span>
              <span className="group-hover:rotate-180 transition-transform duration-500">↻</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResultCard;
