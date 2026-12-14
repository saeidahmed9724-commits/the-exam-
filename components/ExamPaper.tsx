import React, { useEffect, useState, useRef } from 'react';
import { Question, UserAnswer } from '../types';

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
}

// Visual State Machine Phases
type ViewState = 'enter' | 'idle' | 'feedback' | 'exit' | 'gap';

const ExamPaper: React.FC<ExamPaperProps> = ({ 
  questions, currentSectionTitle, answers, onAnswer, onNext, onExit, isLastSection, totalQuestionsCount, timerSeconds
}) => {
  // Local state
  const [localIndex, setLocalIndex] = useState(0);
  const [viewState, setViewState] = useState<ViewState>('enter');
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
  
  // Locks
  const isAnsweredRef = useRef(false);

  // --- CRITICAL FIX: Keep track of the latest onNext function ---
  const onNextRef = useRef(onNext);
  useEffect(() => {
    onNextRef.current = onNext;
  }, [onNext]);

  // Reset when section title changes or question index changes
  useEffect(() => {
    setLocalIndex(0);
    setViewState('enter');
  }, [currentSectionTitle]);

  // 1. Reset Timer, Lock when Question Changes
  useEffect(() => {
    if (timerSeconds > 0) {
        setTimeLeft(timerSeconds);
    } else {
        setTimeLeft(0);
    }
    isAnsweredRef.current = false; // Unlock for new question
    
    // Clear any running interval immediately
    if (timerRef.current) clearInterval(timerRef.current);

  }, [localIndex, timerSeconds, questions]);

  // 2. Timer Ticking Effect
  useEffect(() => {
    // Disable ticking if timerSeconds is 0
    if (timerSeconds === 0) return;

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
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [localIndex, viewState, questions, timerSeconds]); 

  // 3. Timeout Trigger Effect
  useEffect(() => {
    // Disable timeout if timerSeconds is 0
    if (timerSeconds === 0) return;

    const currentQ = questions[localIndex];
    if (timeLeft === 0 && !isAnsweredRef.current && currentQ?.type !== 'ESSAY' && (viewState === 'idle' || viewState === 'enter')) {
       handleTimeOut();
    }
  }, [timeLeft, viewState, localIndex, timerSeconds]);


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
    if (viewState !== 'idle' && value !== 'TIMEOUT') return;

    // Lock immediately
    isAnsweredRef.current = true;
    if (timerRef.current) clearInterval(timerRef.current);
    
    // 3. Commit Answer
    onAnswer(q.id, value);

    // 4. Start Feedback Phase
    setViewState('feedback');

    // 5. Auto Advance Logic
    setTimeout(() => {
      advanceToNext();
    }, 1200);
  };

  const advanceToNext = () => {
    // Start Exit Animation
    setViewState('exit');

    setTimeout(() => {
      setViewState('gap');
      setTimeout(() => {
          const nextIndex = localIndex + 1;
          if (nextIndex < questions.length) {
            setLocalIndex(nextIndex);
            setViewState('enter'); 
            setTimeout(() => setViewState('idle'), 250);
          } else {
            // CRITICAL FIX: Use the ref to call the latest onNext
            if (onNextRef.current) {
              onNextRef.current();
            }
          }
      }, 100);
    }, 200);
  };

  const handleEssayAnswer = (qId: string, value: string) => {
    onAnswer(qId, value);
  };
  
  const handleNextEssay = () => {
    advanceToNext();
  };

  // Force idle safety
  useEffect(() => {
    if (viewState === 'enter') {
       const t = setTimeout(() => setViewState('idle'), 260);
       return () => clearTimeout(t);
    }
  }, [localIndex]);

  // --- RENDER ---
  const currentQ = questions[localIndex];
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

  const getTimerTheme = () => {
    if (timerSeconds === 0) {
      return {
        stroke: '#00C8FF',
        text: 'text-[#63D6FF]',
        glow: 'shadow-[0_0_24px_rgba(0,200,255,0.4)]',
        urgent: false,
      };
    }
    const halfTime = timerSeconds / 2;
    const quarterTime = timerSeconds / 4;
    if (timeLeft > halfTime) {
      return {
        stroke: '#00C8FF',
        text: 'text-[#63D6FF]',
        glow: 'shadow-[0_0_24px_rgba(0,200,255,0.35)]',
        urgent: false,
      };
    }
    if (timeLeft > quarterTime) {
      return {
        stroke: '#F59E0B',
        text: 'text-amber-400',
        glow: 'shadow-[0_0_24px_rgba(245,158,11,0.4)]',
        urgent: false,
      };
    }
    return {
      stroke: '#FF4A70',
      text: 'text-[#FF4A70]',
      glow: 'shadow-[0_0_28px_rgba(255,74,112,0.6)] animate-pulse',
      urgent: true,
    };
  };

  const timerTheme = getTimerTheme();
  const timerRadius = 26;
  const timerCircumference = 2 * Math.PI * timerRadius;
  const timerFraction = timerSeconds > 0 ? Math.max(0, timeLeft / timerSeconds) : 1;
  const timerDashOffset = timerCircumference * (1 - timerFraction);

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col min-h-[72vh] sm:min-h-[76vh] relative text-right px-1 sm:px-2 pb-safe">
      
      {/* Top HUD Progress Bar */}
      <div className="glass-panel holo-border px-3.5 sm:px-6 py-2.5 sm:py-3.5 flex justify-between items-center gap-3 sticky top-1.5 z-30 rounded-2xl sm:rounded-3xl mb-6 sm:mb-7 transition-all">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
           <button 
             onClick={onExit}
             className="touch-press p-2 sm:p-2.5 bg-[#081A3A] hover:bg-[#FF4A70]/20 border border-[#2EA8FF]/30 hover:border-[#FF4A70]/50 rounded-xl sm:rounded-2xl text-[#C7D4F5] hover:text-white transition-all cursor-pointer group shrink-0"
             title="خروج"
           >
             <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="group-hover:-translate-x-0.5 transition-transform">
               <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
               <polyline points="16 17 21 12 16 7"></polyline>
               <line x1="21" y1="12" x2="9" y2="12"></line>
             </svg>
           </button>
           <div className="min-w-0">
             <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-[#00C8FF] block">القسم الحالي</span>
             <h2 className="text-sm sm:text-lg md:text-xl font-black text-white drop-shadow-md truncate">
               {currentSectionTitle}
             </h2>
           </div>
        </div>

        <div className="flex items-center gap-3 flex-1 max-w-[140px] sm:max-w-xs justify-end shrink-0">
          <div className="flex-1 flex flex-col items-end">
             <div className="flex items-center justify-between w-full text-[10px] sm:text-[11px] font-black mb-1">
               <span className="text-[#63D6FF]">{progressPercent}%</span>
               <span className="text-[#C7D4F5]">
                 <strong className="text-white">{Math.min(answeredCount + 1, totalQuestionsCount)}</strong>/{totalQuestionsCount}
               </span>
             </div>
             <div className="w-full h-2.5 sm:h-3 bg-[#030817] rounded-full overflow-hidden border border-[#2EA8FF]/30 p-[2px]">
                <div 
                  className="h-full bg-gradient-to-r from-[#1E6DFF] via-[#2EA8FF] to-[#00C8FF] transition-all duration-700 ease-out rounded-full shadow-[0_0_12px_#00C8FF] relative"
                  style={{ width: `${Math.max(4, progressPercent)}%` }}
                >
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-white shadow-[0_0_8px_#FFFFFF]" />
                </div>
             </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className={`flex-1 pb-6 sm:pb-8 flex flex-col justify-center ${animClass}`}>
        
        {/* Question Card */}
        <div className="glass-panel holo-border rounded-3xl sm:rounded-[2.25rem] p-4 pt-7 sm:p-7 md:p-8 mb-4 sm:mb-5 relative overflow-visible">
          
          {/* Holographic Question Number Badge */}
          <div className="absolute -top-4 right-3 sm:-top-5 sm:-right-4 flex items-center gap-2 z-20">
            <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#1E6DFF] to-[#00C8FF] text-white font-black flex flex-col items-center justify-center shadow-[0_0_24px_rgba(0,200,255,0.55)] border-2 border-[#030817] rotate-3">
               <span className="text-[8px] sm:text-[9px] opacity-85 leading-none">سؤال</span>
               <span className="text-base sm:text-xl leading-tight">{localIndex + 1}</span>
            </div>
          </div>

          {/* SVG Circular Countdown Ring Timer */}
          {currentQ.type !== 'ESSAY' && (
            <div className={`absolute -top-5 left-2 sm:-top-6 sm:-left-3 w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#030817]/95 border border-[#2EA8FF]/35 flex items-center justify-center z-20 transition-all duration-300 ${timerTheme.glow}`}>
              <svg className="w-14 h-14 sm:w-16 sm:h-16 -rotate-90" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r={timerRadius}
                  stroke="rgba(46, 168, 255, 0.16)"
                  strokeWidth="4.5"
                  fill="transparent"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={timerRadius}
                  stroke={timerTheme.stroke}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  fill="transparent"
                  strokeDasharray={timerCircumference}
                  strokeDashoffset={timerDashOffset}
                  style={{ transition: 'stroke-dashoffset 0.9s linear, stroke 0.3s ease' }}
                />
              </svg>
              <div className={`absolute inset-0 flex flex-col items-center justify-center ${timerTheme.text}`}>
                {timerSeconds === 0 ? (
                  <span className="text-xl sm:text-2xl font-black leading-none">∞</span>
                ) : (
                  <>
                    <span className="text-sm sm:text-base font-black leading-none">{timeLeft}</span>
                    <span className="text-[7px] sm:text-[8px] font-bold opacity-75">ث</span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* --- MEDIA DISPLAY AREA --- */}
          {currentQ.media && (
            <div className="mb-4 sm:mb-6 mt-2 flex justify-center w-full relative z-10">
              {currentQ.media.type === 'image' && (
                <img src={currentQ.media.url} alt="Question Attachment" className="max-h-52 sm:max-h-64 rounded-2xl shadow-xl border border-[#2EA8FF]/30 object-contain bg-[#030817]/60" />
              )}
              {currentQ.media.type === 'video' && (
                <video src={currentQ.media.url} controls className="max-h-52 sm:max-h-64 w-full max-w-lg rounded-2xl shadow-xl border border-[#2EA8FF]/30 bg-[#030817]/60" />
              )}
              {currentQ.media.type === 'audio' && (
                <div className="w-full max-w-md bg-[#081A3A]/80 p-3.5 sm:p-4 rounded-2xl border border-[#2EA8FF]/30">
                   <div className="text-xs text-[#63D6FF] font-bold mb-2 flex items-center gap-2">
                     <span>🔊</span>
                     <span>استمع للمقطع التالي:</span>
                   </div>
                   <audio src={currentQ.media.url} controls className="w-full" />
                </div>
              )}
            </div>
          )}

          {/* --- CONTEXT AREA --- */}
          {currentQ.context && (
            <div className="mb-4 sm:mb-6 mt-2 p-3.5 sm:p-5 bg-[#00C8FF]/10 border-r-4 border-[#00C8FF] rounded-2xl text-[#C7D4F5] flex flex-col gap-1.5 sm:gap-2 relative overflow-y-auto max-h-40 sm:max-h-none custom-scrollbar group">
               <div className="flex items-center gap-2">
                 <span className="p-1 bg-[#00C8FF]/20 rounded-lg text-xs sm:text-sm">📋</span>
                 <span className="font-black text-xs sm:text-sm uppercase tracking-wider text-[#63D6FF]">معطيات السؤال</span>
               </div>
               <div className="text-sm sm:text-base md:text-lg font-medium leading-relaxed whitespace-pre-wrap text-white/95">
                 {currentQ.context}
               </div>
            </div>
          )}

          {/* --- IMPORTANT BADGE --- */}
          {currentQ.isImportant && (
            <div className="mb-3 flex justify-center">
              <div className="flex items-center gap-1.5 bg-[#FF4A70]/20 text-[#FF4A70] px-3 sm:px-4 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-black shadow-[0_0_20px_rgba(255,74,112,0.3)] border border-[#FF4A70]/50 animate-pulse">
                <span className="w-2 h-2 rounded-full bg-[#FF4A70] shadow-[0_0_8px_#FF4A70]"></span>
                <span className="tracking-wider">⭐ سؤال مهم جداً</span>
              </div>
            </div>
          )}

          {currentSectionTitle === 'الترجمة إلى العربية' && (
            <div className="mb-3 flex justify-center">
              <div className="flex items-center gap-2 bg-[#00C8FF]/15 text-[#63D6FF] px-3 sm:px-4 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-black border border-[#00C8FF]/40">
                <span>🗣️ ترجم العبارة التالية إلى اللغة العربية</span>
              </div>
            </div>
          )}

          <h3 className="text-lg sm:text-2xl md:text-3xl font-black text-white leading-relaxed mt-2 relative z-10 text-center drop-shadow-md">
            {currentQ.text}
          </h3>

          {currentQ.id === 'fa_mcq_16' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal16(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_18' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal18(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_19' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal19(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_20' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal20(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_21' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal21(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_22' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal22(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_23' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal23(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_24' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal24(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_25' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal25(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_26' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal26(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_27' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal27(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_31' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal31(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_32' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_33' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal33(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_34' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal34(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_42' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal42(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_43' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal43(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_44' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal44(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}

          {currentQ.id === 'fa_mcq_57' && (
            <div className="mt-6 flex justify-center relative z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSolutionModal57(true);
                }}
                className="flex items-center gap-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-xs md:text-sm px-5 py-2.5 rounded-xl transition-all duration-300 transform active:scale-95 shadow-lg shadow-cyan-500/20 cursor-pointer border border-[#00C8FF]/20"
              >
                <span className="text-base">💡</span>
                <span>شرح الحل بالخطوات (اضغط هنا)</span>
              </button>
            </div>
          )}
        </div>

        {/* --- OPTIONS --- */}
        <div className="flex flex-col gap-3 relative">
            
            {/* MCQ Options */}
            {currentQ.type === 'MCQ' && currentQ.options?.map((optText, optIdx) => {
                const valStr = optIdx.toString();
                const isSelected = currentAnswer === valStr;
                const isCorrect = valStr === currentQ.correctAnswer;
                const letters = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
                const letter = letters[optIdx] || String(optIdx + 1);
                
                let cardClass = `
                  touch-press group relative w-full p-3.5 sm:p-4 rounded-2xl border-2 flex items-center justify-between gap-3 sm:gap-4
                  transition-all duration-300 ease-out select-none overflow-hidden min-h-[54px]
                `;
                let badgeClass = 'w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center font-black text-sm sm:text-base shrink-0 transition-all duration-300 border ';
                let icon = null;

                if (viewState === 'idle' || viewState === 'enter') {
                  cardClass += " glass-card shine-sweep border-[#2EA8FF]/25 hover:border-[#00C8FF] hover:bg-[#1E6DFF]/15 cursor-pointer active:scale-[0.985] text-white hover:-translate-x-1.5 hover:shadow-[0_12px_30px_rgba(0,200,255,0.2)]";
                  badgeClass += " bg-[#030817]/80 border-[#2EA8FF]/35 text-[#63D6FF] group-hover:bg-[#00C8FF] group-hover:text-[#030817] group-hover:scale-110";
                } else if (isFeedbackPhase) {
                  if (isSelected) {
                    if (isCorrect) {
                       cardClass += " bg-emerald-500/20 border-emerald-400 text-emerald-100 animate-pulse-scale z-10 shadow-[0_0_30px_rgba(16,185,129,0.45)]";
                       badgeClass += " bg-emerald-500 border-emerald-300 text-white scale-110";
                       icon = <span className="text-2xl animate-enter-card shrink-0">✅</span>;
                    } else {
                       cardClass += " bg-[#FF4A70]/20 border-[#FF4A70] text-rose-100 animate-shake z-10 shadow-[0_0_30px_rgba(255,74,112,0.45)]";
                       badgeClass += " bg-[#FF4A70] border-rose-300 text-white";
                       icon = <span className="text-2xl animate-enter-card shrink-0">❌</span>;
                    }
                  } else if (isCorrect) {
                     cardClass += " bg-emerald-500/15 border-emerald-400/75 text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.25)]";
                     badgeClass += " bg-emerald-500/30 border-emerald-400 text-emerald-200";
                     icon = <span className="text-xl shrink-0">✅</span>;
                  } else {
                     cardClass += " opacity-30 border-white/5 bg-transparent text-slate-500 scale-[0.98]";
                     badgeClass += " bg-white/5 border-white/10 text-slate-500";
                  }
                }

                return (
                  <div 
                    key={valStr}
                    className={cardClass}
                    style={{ animationDelay: `${optIdx * 55}ms` }}
                    onClick={() => handleOptionClick(currentQ, valStr)}
                  >
                    {/* Radial flash when selected & correct */}
                    {isFeedbackPhase && isSelected && isCorrect && (
                      <span
                        className="pointer-events-none absolute inset-0 rounded-2xl bg-emerald-400/20"
                        style={{ animation: 'shockwaveBurst 0.65s ease-out forwards' }}
                      />
                    )}
                    <div className="flex items-center gap-3 sm:gap-3.5 relative z-10 flex-1">
                      <span className={badgeClass}>{letter}</span>
                      <span className="text-sm sm:text-lg font-bold leading-snug">{optText}</span>
                    </div>
                    <div className="relative z-10">{icon}</div>
                  </div>
                );
            })}

            {/* TF Options */}
            {currentQ.type === 'TF' && (
              <div className="grid grid-cols-2 gap-3.5 sm:gap-5 items-stretch justify-center mt-1 sm:mt-2 w-full">
                {['false', 'true'].map((valStr) => {
                  const label = valStr === 'true' ? 'صح' : 'خطأ';
                  const iconChar = valStr === 'true' ? '✅' : '❌';
                  const isSelected = currentAnswer === valStr;
                  const isCorrect = valStr === currentQ.correctAnswer;
                  
                  let btnClass = `
                     touch-press group relative py-6 sm:py-8 px-4 sm:px-5 rounded-2xl sm:rounded-[2rem] border font-black text-xl sm:text-2xl md:text-3xl flex flex-col items-center justify-center gap-2 sm:gap-3
                     transition-all duration-300 transform select-none cursor-pointer overflow-hidden shine-sweep
                  `;

                  const colorClass = valStr === 'true' 
                    ? "glass-card border-[#00C8FF]/30 hover:bg-emerald-500/15 hover:border-emerald-400 text-emerald-300" 
                    : "glass-card border-[#FF4A70]/30 hover:bg-[#FF4A70]/15 hover:border-[#FF4A70] text-[#FF4A70]";

                  if (viewState === 'idle' || viewState === 'enter') {
                     btnClass += ` ${colorClass} hover:-translate-y-2 active:scale-95 shadow-xl`;
                  } else if (isFeedbackPhase) {
                     if (isSelected) {
                        if (isCorrect) {
                           btnClass += " bg-emerald-600/85 border-emerald-300 text-white animate-pulse-scale shadow-[0_0_35px_rgba(16,185,129,0.65)] scale-[1.03]";
                        } else {
                           btnClass += " bg-[#D62E51]/85 border-[#FF4A70] text-white animate-shake shadow-[0_0_35px_rgba(255,74,112,0.65)]";
                        }
                     } else if (isCorrect) {
                        btnClass += " bg-emerald-500/25 border-emerald-400 text-emerald-200 scale-95 shadow-[0_0_20px_rgba(16,185,129,0.3)]";
                     } else {
                        btnClass += " opacity-25 scale-90 grayscale border-transparent bg-[#081A3A]/40";
                     }
                  }

                  return (
                    <button key={valStr} className={btnClass} onClick={() => handleOptionClick(currentQ, valStr)}>
                       <span className="text-5xl group-hover:scale-125 transition-transform duration-300">{iconChar}</span>
                       <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Essay Input */}
            {currentQ.type === 'ESSAY' && (
               <div className="flex flex-col gap-3.5 sm:gap-4 animate-card-3d-in w-full">
                 <div className="glass-panel rounded-2xl sm:rounded-3xl p-1.5 sm:p-2 border border-[#2EA8FF]/35 focus-within:border-[#00C8FF] focus-within:shadow-[0_0_25px_rgba(0,200,255,0.25)] transition-all">
                    <textarea 
                      className="w-full bg-transparent p-4 sm:p-6 text-base sm:text-lg md:text-xl min-h-[160px] sm:min-h-[210px] focus:outline-none text-white placeholder:text-slate-400 leading-relaxed text-right"
                      placeholder={currentSectionTitle === 'الترجمة إلى العربية' ? "اكتب الترجمة العربية للعبارة هنا..." : "اكتب إجابتك هنا..."}
                      onChange={(e) => handleEssayAnswer(currentQ.id, e.target.value)}
                      value={answers.find(a => a.questionId === currentQ.id)?.answer || ''}
                    />
                 </div>
                 <button onClick={handleNextEssay} className="touch-press w-full sm:w-auto sm:self-end px-10 py-3.5 sm:py-4 neon-glow-btn-primary shine-sweep rounded-2xl font-black text-base sm:text-lg cursor-pointer">
                   التالي ←
                 </button>
               </div>
            )}

        </div>
      </div>

      {/* Solution Steps Modal for Question 32 */}
      {showSolutionModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حل مسألة هامش الأمان</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب ربح الوحدة (هامش المساهمة)
                </h5>
                <p className="leading-relaxed text-slate-300">
                  كل وحدة تُباع بسعر <strong className="text-white font-black text-base">9 جنيه</strong>، وتكلفتها المتغيرة <strong className="text-white font-black text-base">6 جنيه</strong>.
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#00C8FF] text-xl font-black border border-white/5">
                  9 − 6 = 3 جنيه
                </div>
                <span className="text-slate-400 text-xs text-right block">يعني كل وحدة تساهم بـ 3 جنيه في تغطية التكاليف الثابتة.</span>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نقطة التعادل
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نقطة التعادل هي عدد الوحدات التي تغطي التكاليف الثابتة فقط دون ربح أو خسارة. التكاليف الثابتة تبلغ <strong className="text-white font-black">54,000 جنيه</strong>.
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#00C8FF] text-xl font-black border border-white/5">
                  54,000 ÷ 3 = 18,000 وحدة
                </div>
                <span className="text-slate-400 text-xs text-right block">يعني لازم الشركة تبيع 18,000 وحدة على الأقل حتى لا تخسر.</span>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب المبيعات الفعلية بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات الفعلية الإجمالية قيمتها <strong className="text-white font-black">180,000 جنيه</strong> وسعر بيع الوحدة <strong className="text-white font-black">9 جنيه</strong>.
                </p>
                <p className="text-xs text-slate-300 mt-2 font-bold select-none text-right block">عدد الوحدات المباعة:</p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#00C8FF] text-xl font-black border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حل التكاليف الثابتة</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب إجمالي المبيعات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  إجمالي المبيعات = عدد الوحدات × سعر البيع
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#00C8FF] text-xl font-black border border-white/5">
                  3,000 × 100 = 300,000 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب إجمالي التكاليف المتغيرة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  إجمالي التكاليف المتغيرة = عدد الوحدات × التكلفة المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#00C8FF] text-xl font-black border border-white/5">
                  3,000 × 60 = 180,000 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = إجمالي المبيعات − إجمالي التكاليف المتغيرة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#00C8FF] text-xl font-black border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب نسبة هامش المساهمة</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = المبيعات − التكاليف المتغيرة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#00C8FF] text-xl font-black border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب نقطة التعادل بالوحدات</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب صافي الدخل</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = المبيعات × نسبة هامش المساهمة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#00C8FF] text-xl font-black border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب التكاليف المتغيرة</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = المبيعات × نسبة هامش المساهمة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#00C8FF] text-xl font-black border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب صافي الدخل</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة الإجمالي
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = (سعر بيع الوحدة − التكلفة المتغيرة للوحدة) × عدد الوحدات المباعة
                </p>
                <div className="bg-black/40 px-3 py-2 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-lg font-bold border border-white/5">
                  (500 − 350) × 3,000
                </div>
                <div className="bg-black/40 px-3 py-2 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-black border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب قيمة مبيعات التعادل</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة للوحدة = سعر البيع − التكلفة المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
                  500 − 350 = 150 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نسبة هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نسبة هامش المساهمة = هامش المساهمة للوحدة ÷ سعر البيع
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب نقطة التعادل بالوحدات</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة للوحدة = سعر البيع − التكلفة المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب قيمة المبيعات المستهدفة</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نجمع التكاليف الثابتة والدخل المستهدف
                </h5>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب نسبة هامش الأمان</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب المبيعات الفعلية بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات بالوحدات = قيمة المبيعات ÷ سعر بيع الوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
                  2,000,000 ÷ 20 = 100,000 وحدة
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب هامش الأمان بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش الأمان بالوحدات = المبيعات الفعلية بالوحدات − حجم مبيعات التعادل
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب هامش الأمان بالقيمة</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب نقطة التعادل بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نقطة التعادل = التكاليف الثابتة ÷ هامش المساهمة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
                  300,000 ÷ 80 = 3,750 وحدة
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب سعر بيع الوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات = 5,000 وحدة بقيمة 1,000,000 جنيه
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
                  1,000,000 ÷ 5,000 = 200 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب مبيعات التعادل بالقيمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  مبيعات التعادل بالقيمة = نقطة التعادل (بالوحدات) × سعر بيع الوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب حجم التعادل بالوحدات</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة للوحدة = سعر البيع × نسبة هامش المساهمة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب الأثر على هامش المساهمة</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نسبة هامش المساهمة قبل الزيادة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نسبة هامش المساهمة = 100% − نسبة التكاليف المتغيرة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
                  100% − 60% = 40%
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> افتراض مبيعات للتوضيح
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نفترض أن قيمة المبيعات الأصلية كانت 100 جنيه:<br />
                  • التكاليف المتغيرة تبلغ = 60 جنيه<br />
                  • هامش المساهمة الأصلي = 40 جنيه
                </p>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب عدد الوحدات المطلوبة</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب إجمالي التكاليف المتغيرة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  إجمالي التكاليف المتغيرة للوحدة = المواد المباشرة + العمالة المباشرة + التكاليف المتغيرة الصناعية + التكاليف المباشرة الأخرى
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
                  22 + 15 + 10 + 3 = 50 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  هامش المساهمة للوحدة = سعر البيع − التكاليف المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات قرار المعالجة أو البيع</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب الإيراد الإضافي من المعالجة
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  الإيراد الإضافي = (سعر البيع بعد المعالجة − سعر البيع الحالي) × حجم الإنتاج
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
                  (13 − 10) × 1,000 = 3 × 1,000 = 3,000 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">الحد الأقصى لسعر الشراء الخارجي</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> تحديد إجمالي التكاليف الموفرة (القابلة للتجنب)
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  إجمالي التكاليف التي يتم تجنبها في حال الشراء الخارجي = التكاليف المتغيرة + التوفير في التكاليف الثابتة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">الحد الأقصى مع فرصة بديلة</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> فهم فكرة البديل (منفعة الفرصة البديلة)
                </h5>
                <p className="leading-relaxed text-slate-300 text-xs">
                  عند شراء المنتج من الخارج، ستتاح للشركة إمكانية استغلال الطاقة الإنتاجية الشاغرة لإنتاج منتج آخر يدر عليها هامش ربح إضافي تبلغ قيمته <span className="text-emerald-400 font-bold">4,000 جنيه</span>. هذا يعتبر ميزة ومنفعة إضافية من الشراء الخارجي.
                </p>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> تجميع إجمالي المنافع والتكاليف الملائمة القابلة للتجنب
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  الحد الأقصى لسعر الشراء = التكاليف القابلة للتجنب + منفعة الفرصة البديلة (المنتج البديل)
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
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
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[150] p-4 animate-fade-in text-right" dir="rtl">
          <div className="bg-[#0c1f40] border border-white/10 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#00C8FF]">خطوات حساب عدد الوحدات المصنعة</h3>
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
                <h5 className="font-extrabold text-[#00C8FF] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب المواد المستخدمة في الإنتاج
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  المواد المستخدمة = مخزون أول المدة + المشتريات − مخزون آخر المدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#00C8FF] text-xl font-bold border border-white/5">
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
