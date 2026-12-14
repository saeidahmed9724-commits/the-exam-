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
  if (viewState === 'enter') animClass = "animate-enter-card";
  else if (viewState === 'exit') animClass = "animate-exit-card";
  
  const isFeedbackPhase = viewState === 'feedback' || viewState === 'exit';
  const currentAnswer = answers.find(a => a.questionId === currentQ.id)?.answer;

  const getTimerColor = () => {
    if (timerSeconds === 0) return 'text-blue-400 border-blue-400/35 shadow-[0_0_15px_rgba(0,200,255,0.3)] bg-blue-950/20';
    
    const halfTime = timerSeconds / 2;
    const quarterTime = timerSeconds / 4;
    
    if (timeLeft > halfTime) return 'text-emerald-400 border-emerald-400/35 bg-emerald-950/25 shadow-[0_0_15px_rgba(16,185,129,0.2)]';
    if (timeLeft > quarterTime) return 'text-amber-400 border-amber-400/35 bg-amber-950/25 shadow-[0_0_15px_rgba(245,158,11,0.2)]';
    return 'text-rose-450 border-rose-550/50 bg-rose-950/30 shadow-[0_0_15px_rgba(239,68,68,0.3)] animate-pulse';
  };

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col min-h-[80vh] relative text-right">
      
      {/* Header (Progress) */}
      <div className="bg-[#081A3A]/90 backdrop-blur-xl border border-white/10 px-6 py-4 flex justify-between items-center sticky top-0 z-30 shadow-2xl rounded-b-3xl mb-12 transition-all">
        <div className="flex items-center gap-3">
           <button 
             onClick={onExit}
             className="p-2 hover:bg-white/10 rounded-full text-white/70 hover:text-white transition-all cursor-pointer"
             title="خروج"
           >
             <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
               <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
               <polyline points="16 17 21 12 16 7"></polyline>
               <line x1="21" y1="12" x2="9" y2="12"></line>
             </svg>
           </button>
           <h2 className="text-xl font-extrabold text-white drop-shadow-md">
             {currentSectionTitle}
           </h2>
        </div>
        <div className="flex flex-col items-end w-1/3">
           <div className="w-full h-2.5 bg-slate-950/60 rounded-full overflow-hidden border border-white/10">
              <div 
                className="h-full bg-gradient-to-r from-[#00C8FF] to-[#1E6DFF] transition-all duration-700 ease-out rounded-full shadow-[0_0_8px_#00C8FF]"
                style={{ width: `${progressPercent}%` }}
              ></div>
           </div>
           <span className="text-xs text-slate-350 mt-1 font-bold">{Math.min(answeredCount, totalQuestionsCount)} / {totalQuestionsCount}</span>
        </div>
      </div>

      {/* Main Content */}
      <div className={`flex-1 px-4 pb-20 flex flex-col justify-center ${animClass}`}>
        
        {/* Question Card */}
        <div className="glass-card rounded-[2rem] shadow-2xl border border-white/15 p-8 md:p-10 mb-8 relative overflow-visible">
          
          <div className="absolute -top-5 -right-5 w-14 h-14 rounded-full bg-gradient-to-tr from-[#1E6DFF] to-[#00C8FF] text-white font-black flex items-center justify-center shadow-[0_0_15px_rgba(0,200,255,0.4)] border-4 border-[#030817] z-10 text-lg">
             {localIndex + 1}
          </div>

          {currentQ.type !== 'ESSAY' && (
            <div className={`absolute -top-4 -left-2 w-16 h-16 rounded-full border-4 flex items-center justify-center shadow-xl z-20 transition-all duration-500 ${getTimerColor()}`}>
               <div className="text-center">
                 {timerSeconds === 0 ? (
                    <span className="text-3xl font-black block leading-none pb-1">∞</span>
                 ) : (
                    <>
                    <span className="text-xl font-black block leading-none">{timeLeft}</span>
                    <span className="text-[10px] opacity-70 block">ثانية</span>
                    </>
                 )}
               </div>
            </div>
          )}

          {/* --- MEDIA DISPLAY AREA --- */}
          {currentQ.media && (
            <div className="mb-6 flex justify-center w-full relative z-10">
              {currentQ.media.type === 'image' && (
                <img src={currentQ.media.url} alt="Question Attachment" className="max-h-64 rounded-xl shadow-lg border border-white/10 object-contain bg-black/20" />
              )}
              {currentQ.media.type === 'video' && (
                <video src={currentQ.media.url} controls className="max-h-64 w-full max-w-lg rounded-xl shadow-lg border border-white/10 bg-black/20" />
              )}
              {currentQ.media.type === 'audio' && (
                <div className="w-full max-w-md bg-white/5 p-4 rounded-xl backdrop-blur-md border border-white/10">
                   <div className="text-xs text-slate-350 mb-2 flex items-center gap-2">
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
            <div className="mb-6 p-5 bg-[#00C8FF]/10 border-l-4 border-[#00C8FF] rounded-xl text-indigo-100 flex flex-col gap-2 relative overflow-hidden group">
               <div className="flex items-center gap-2 mb-1">
                 <span className="p-1.5 bg-[#00C8FF]/20 rounded-lg">📋</span>
                 <span className="font-extrabold text-sm uppercase tracking-wider text-[#00C8FF]">معطيات السؤال</span>
               </div>
               <div className="text-lg font-medium leading-relaxed whitespace-pre-wrap">
                 {currentQ.context}
               </div>
               {/* Decorative background pulse */}
               <div className="absolute top-0 right-0 w-32 h-32 bg-[#00C8FF]/5 rounded-full -mr-16 -mt-16 blur-2xl group-hover:scale-110 transition-transform duration-1000"></div>
            </div>
          )}

          {/* --- IMPORTANT BADGE --- */}
          {currentQ.isImportant && (
            <div className="mb-4 flex justify-center animate-pulse">
              <div className="flex items-center gap-1.5 bg-rose-500 text-white px-3.5 py-1.5 rounded-full text-xs font-black shadow-lg shadow-rose-500/40 border border-white/15">
                <span className="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_white]"></span>
                <span className="tracking-widest uppercase">سؤال مهم جداً</span>
              </div>
            </div>
          )}

          {currentSectionTitle === 'الترجمة إلى العربية' && (
            <div className="mb-4 flex justify-center">
              <div className="flex items-center gap-1.5 bg-emerald-600 text-white px-4 py-1.5 rounded-full text-xs font-black shadow-lg shadow-emerald-500/40 border border-white/15">
                <span className="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_white]"></span>
                <span className="tracking-wider">🗣️ ترجم العبارة التالية إلى اللغة العربية</span>
              </div>
            </div>
          )}

          <h3 className="text-2xl md:text-3xl font-black text-white leading-snug mt-2 relative z-10 text-center drop-shadow-md">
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
        <div className="flex flex-col gap-4 relative">
            
            {/* MCQ Options */}
            {currentQ.type === 'MCQ' && currentQ.options?.map((optText, optIdx) => {
                const valStr = optIdx.toString();
                const isSelected = currentAnswer === valStr;
                const isCorrect = valStr === currentQ.correctAnswer;
                
                let cardClass = `
                  relative w-full p-5 rounded-2xl border flex items-center justify-between
                  transition-all duration-300 ease-out select-none
                `;
                let icon = null;

                if (viewState === 'idle' || viewState === 'enter') {
                  cardClass += " bg-white/5 border-white/10 hover:border-[#00C8FF]/50 hover:bg-[#00C8FF]/5 cursor-pointer active:scale-[0.99] text-white hover:translate-x-[-4px]";
                } else if (isFeedbackPhase) {
                  if (isSelected) {
                    if (isCorrect) {
                       cardClass += " bg-emerald-950/40 border-emerald-500 text-emerald-300 animate-pulse-scale z-10 shadow-[0_0_15px_rgba(16,185,129,0.3)] pr-4";
                       icon = <span className="text-2xl animate-enter-card shrink-0">✅</span>;
                    } else {
                       cardClass += " bg-rose-950/40 border-rose-500 text-rose-350 animate-shake z-10 shadow-[0_0_15px_rgba(244,63,94,0.3)] pr-4";
                       icon = <span className="text-2xl animate-enter-card shrink-0">❌</span>;
                    }
                  } else if (isCorrect) {
                     cardClass += " bg-emerald-950/20 border-emerald-500/50 text-emerald-300/85 pr-4";
                     icon = <span className="text-lg opacity-70 shrink-0">✅</span>;
                  } else {
                     cardClass += " opacity-30 border-white/5 bg-transparent text-slate-500 line-through";
                  }
                }

                return (
                  <div 
                    key={valStr}
                    className={cardClass}
                    style={{ animationDelay: `${optIdx * 50}ms` }}
                    onClick={() => handleOptionClick(currentQ, valStr)}
                  >
                    <span className="text-lg font-bold pr-1">{optText}</span>
                    {icon}
                  </div>
                );
            })}

            {/* TF Options */}
            {currentQ.type === 'TF' && (
              <div className="flex flex-row gap-6 items-center justify-center mt-4 w-full">
                {['false', 'true'].map((valStr) => {
                  const label = valStr === 'true' ? 'صح' : 'خطأ';
                  const iconChar = valStr === 'true' ? '✅' : '❌';
                  const isSelected = currentAnswer === valStr;
                  const isCorrect = valStr === currentQ.correctAnswer;
                  
                  let btnClass = `
                     flex-1 py-6 px-4 rounded-[1.5rem] border font-black text-2xl flex flex-col items-center gap-2
                     transition-all duration-300 transform select-none cursor-pointer
                  `;

                  const colorClass = valStr === 'true' 
                    ? "bg-white/5 border-white/10 hover:bg-emerald-950/25 hover:border-emerald-500/35 text-emerald-400" 
                    : "bg-white/5 border-white/10 hover:bg-rose-950/25 hover:border-rose-500/35 text-rose-450";

                  if (viewState === 'idle' || viewState === 'enter') {
                     btnClass += ` ${colorClass} hover:-translate-y-1 active:scale-95 shadow-lg`;
                  } else if (isFeedbackPhase) {
                     if (isSelected) {
                        if (isCorrect) {
                           btnClass += " bg-emerald-600 border-emerald-500 text-white animate-pulse-scale shadow-[0_0_15px_rgba(16,185,129,0.55)]";
                        } else {
                           btnClass += " bg-rose-600 border-rose-500 text-white animate-shake shadow-[0_0_15px_rgba(244,63,94,0.55)]";
                        }
                     } else if (isCorrect) {
                        btnClass += " bg-emerald-950/45 border-emerald-500/50 text-emerald-300 opacity-80 scale-95";
                     } else {
                        btnClass += " opacity-20 scale-90 grayscale border-transparent bg-[#081A3A]/40";
                     }
                  }

                  return (
                    <button key={valStr} className={btnClass} onClick={() => handleOptionClick(currentQ, valStr)}>
                       <span className="text-4xl">{iconChar}</span>
                       <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Essay Input */}
            {currentQ.type === 'ESSAY' && (
               <div className="flex flex-col gap-4 animate-enter-card w-full">
                 <div className="bg-slate-950/60 rounded-2xl p-2 border border-white/15 shadow-sm">
                    <textarea 
                      className="w-full bg-transparent p-6 text-xl min-h-[200px] focus:outline-none text-white placeholder:text-slate-500 leading-relaxed text-right"
                      placeholder={currentSectionTitle === 'الترجمة إلى العربية' ? "اكتب الترجمة العربية للعبارة هنا..." : "اكتب إجابتك هنا..."}
                      onChange={(e) => handleEssayAnswer(currentQ.id, e.target.value)}
                      value={answers.find(a => a.questionId === currentQ.id)?.answer || ''}
                    />
                 </div>
                 <button onClick={handleNextEssay} className="self-end px-10 py-4 neon-glow-btn-primary rounded-full font-black text-lg shadow-xl cursor-pointer">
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
