import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ExamResult, Question } from '../types';
import ConfettiBurst from './ConfettiBurst';
import AnswersReview from './AnswersReview';
import { CheckIcon, CrossIcon, FlagIcon } from './ExamIcons';
import './exam-ui.css';
import { prefersReducedMotion } from '../utils/motion';
import QuestionReportSheet from './QuestionReportSheet';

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

    // Numbers count up over 800ms and slow down at the end.
    const totalDuration = 800;
    const startTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / totalDuration);
      const eased = 1 - Math.pow(1 - t, 3);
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
      title: "عبقري!",
      msg: "دماغك ألماظ.. استمر على المستوى الأسطوري ده!",
    };
    if (p >= 75) return {
      title: "يا جامد!",
      msg: "أداء عالي جداً.. فاضل تكّة بسيطة وتبقى التوب.",
    };
    if (p >= 50) return {
      title: "مش بطال",
      msg: "عدّيت المرحلة بنجاح.. بس محتاج تركيز أكتر المرة الجاية.",
    };
    if (p >= 30) return {
      title: "محتاج تذاكر",
      msg: "البداية مش موفقة، بس تقدر تمتحن على أخطائك وتعوّض فوراً.",
    };
    return {
      title: "لسه بتسخّن",
      msg: "النتيجة محتاجة مراجعة، راجع بنك الأسئلة وجرّب تاني!",
    };
  };

  const mood = getMoodConfig(actualPercentage);
  // Answers review: null = closed. `focusId` scrolls to the tapped question.
  const [review, setReview] = useState<{ filter: 'wrong' | 'all'; focusId?: string } | null>(null);
  // «بلّغ عن سؤال» from the results page: pick a question, then the same report
  // sheet the exam uses.
  const [showReportPicker, setShowReportPicker] = useState(false);
  const [reportQuestion, setReportQuestion] = useState<Question | null>(null);
  const [reportedIds, setReportedIds] = useState<string[]>([]);

  const wrongList = result.details.wrongQuestions || [];
  const wrongById = new Map(wrongList.map((w) => [w.question.id, w.userAnswer]));
  const allQuestions = examQuestions.length ? examQuestions : wrongList.map((w) => w.question);

  return (
    <div className="xb py-2 sm:py-4 px-1 sm:px-2 pb-safe">
      {/* Passing only, once, about 1.5s. Failing gets no celebration. */}
      <ConfettiBurst active={countingDone && result.isPassed && !prefersReducedMotion()} fade={0.0145} />

      {review &&
        createPortal(
          <AnswersReview
            questions={allQuestions}
            wrongById={wrongById}
            filter={review.filter}
            focusId={review.focusId}
            onFilter={(filter) => setReview({ filter })}
            onClose={() => setReview(null)}
            reportedIds={reportedIds}
            onReport={setReportQuestion}
          />,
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

      <div className="flex flex-col gap-3">
        <section className="xb-sheet xb-score">
          <div className={result.isPassed ? undefined : 'xb-fade'}>
            <h2>{mood.title}</h2>
            <p className="xb-muted">{mood.msg}</p>
          </div>
          <div
            className="xb-ring"
            data-level={actualPercentage > 75 ? 'high' : actualPercentage >= 50 ? 'mid' : 'low'}
            role="img"
            aria-label={`نتيجتك ${actualPercentage}%، ${result.totalScore} من ${result.maxScore}`}
          >
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle className="track" cx="60" cy="60" r="52" />
              {actualPercentage > 0 && (
                <circle className="arc" cx="60" cy="60" r="52" pathLength={1} style={{ '--xb-left': 1 - actualPercentage / 100 } as React.CSSProperties} />
              )}
            </svg>
            <div aria-hidden="true">
              <span className="xb-pct">{displayScore}<small>%</small></span>
              <span className="xb-muted">
                {actualPercentage ? Math.round((result.totalScore * displayScore) / actualPercentage) : result.totalScore} من {result.maxScore}
              </span>
            </div>
          </div>
          <div className="xb-counts">
            <span className="xb-good" style={{ '--i': 0 } as React.CSSProperties}><CheckIcon /><strong>{result.details.correctCount}</strong>صح</span>
            <span className="xb-bad" style={{ '--i': 1 } as React.CSSProperties}><CrossIcon /><strong>{result.details.wrongCount}</strong>غلط</span>
          </div>
        </section>

        {isMistakesExam && result.details.wrongCount > 0 && (
          <p className="xb-context">
            محتاج تجيب 100% في امتحان الأخطاء — الإعادة هتمتحنك في كل أخطائك ({retryAllMistakesCount} سؤال) مع بعض من جديد.
          </p>
        )}

        {examQuestions.length > 0 && (
          <section className="xb-sheet">
            <div>
              <h3 className="font-black">ورقة إجابتك</h3>
              <p className="xb-muted">دوس على رقم السؤال تشوف إجابته</p>
            </div>
            <div className="xb-grid">
              {examQuestions.map((q, i) => {
                const wrong = wrongById.has(q.id);
                return (
                  <button
                    key={`${q.id}-${i}`}
                    type="button"
                    className={i < 6 ? 'xb-cell xb-stagger' : 'xb-cell'}
                    data-wrong={wrong}
                    style={{ '--n': i } as React.CSSProperties}
                    aria-label={`سؤال ${i + 1}: ${wrong ? 'غلط' : 'صح'}`}
                    onClick={() => setReview({ filter: wrong ? 'wrong' : 'all', focusId: q.id })}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {result.details.wrongCount > 0 && (
          <>
            <button type="button" className="xb-btn is-primary" onClick={onStartMistakesExam}>
              {isMistakesExam ? `أعد أخطائك كلها (${retryAllMistakesCount})` : 'امتحن أخطائك'}
            </button>
            <button type="button" className="xb-btn" onClick={() => setReview({ filter: 'wrong' })}>
              عرض أخطائك
            </button>
          </>
        )}
        {result.details.wrongCount === 0 && allQuestions.length > 0 && (
          <button type="button" className="xb-btn" onClick={() => setReview({ filter: 'all' })}>
            مراجعة الإجابات
          </button>
        )}
        <button type="button" className="xb-btn" onClick={onRestart}>نجرّب تاني؟</button>
        {examQuestions.length > 0 && (
          <button type="button" className="xb-link justify-center" onClick={() => setShowReportPicker(true)}>
            <FlagIcon />
            بلّغ عن سؤال في الامتحان
          </button>
        )}
      </div>
    </div>
  );
};

export default ResultCard;
