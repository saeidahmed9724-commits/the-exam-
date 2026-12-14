import React, { useEffect, useState, useRef } from 'react';
import { ExamResult } from '../types';

interface ResultCardProps {
  result: ExamResult;
  onRestart: () => void;
  onStartMistakesExam: () => void;
}

// Updated Sound URLs
const SOUNDS = {
  WIN: "https://res.cloudinary.com/dcj7z3sey/video/upload/v1768332488/7324310987_tk_tcdqm3.mp3",
  LOSE: "https://res.cloudinary.com/dcj7z3sey/video/upload/v1768331203/Sad_Romance_sfioad.mp3",
  COUNTING: "https://res.cloudinary.com/dcj7z3sey/video/upload/v1768331048/Digital_counting_ad3jla.mp3"
};

const ResultCard: React.FC<ResultCardProps> = ({ result, onRestart, onStartMistakesExam }) => {
  const [displayScore, setDisplayScore] = useState(0);
  const actualPercentage = Math.round((result.totalScore / result.maxScore) * 100) || 0;

  // Audio Refs
  const countingAudioRef = useRef<HTMLAudioElement | null>(null);
  const resultAudioRef = useRef<HTMLAudioElement | null>(null);

  // Initialize Audios
  useEffect(() => {
    countingAudioRef.current = new Audio(SOUNDS.COUNTING);
    countingAudioRef.current.loop = true; // Loop the counting sound

    // Decide which final sound to play
    const finalSoundUrl = actualPercentage > 50 ? SOUNDS.WIN : SOUNDS.LOSE;
    resultAudioRef.current = new Audio(finalSoundUrl);
    resultAudioRef.current.volume = 0.8;

    return () => {
      // Cleanup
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

  // Counter Animation & Sound Orchestration
  useEffect(() => {
    let start = 0;
    const end = actualPercentage;
    
    // Start Counting Sound immediately
    if (countingAudioRef.current) {
      countingAudioRef.current.play().catch(() => {});
    }

    if (start === end) {
      // If score is 0, just stop counting and play result sound
      if (countingAudioRef.current) countingAudioRef.current.pause();
      if (resultAudioRef.current) resultAudioRef.current.play().catch(() => {});
      return;
    }

    const totalDuration = 2000; // 2 seconds total for counting
    const incrementTime = totalDuration / (end || 1);

    const timer = setInterval(() => {
      start += 1;
      setDisplayScore(start);
      if (start >= end) {
        clearInterval(timer);
        
        // Stop counting sound
        if (countingAudioRef.current) {
          countingAudioRef.current.pause();
          countingAudioRef.current.currentTime = 0;
        }

        // Play result sound
        if (resultAudioRef.current) {
          resultAudioRef.current.play().catch(e => console.warn("Audio blocked", e));
        }
      }
    }, incrementTime);

    return () => clearInterval(timer);
  }, [actualPercentage]);

  // Configuration for "Mood/Thermometer" Logic
  const getMoodConfig = (p: number) => {
    if (p >= 90) return { 
      emoji: "🔥", 
      title: "عبقري!", 
      msg: "دماغك ألماظ.. استمر على المستوى ده!",
      color: "text-purple-400 drop-shadow-[0_0_8px_rgba(192,38,211,0.6)]",
      bg: "bg-purple-950/30 border border-purple-500/20",
      barColor: "bg-gradient-to-r from-purple-500 to-pink-500"
    };
    if (p >= 75) return { 
      emoji: "😎", 
      title: "يا جامد", 
      msg: "أداء عالي.. فاضل تكّة وتبقى التوب.",
      color: "text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.6)]",
      bg: "bg-emerald-950/30 border border-emerald-500/20",
      barColor: "bg-gradient-to-r from-emerald-400 to-teal-500"
    };
    if (p >= 50) return { 
      emoji: "🙂", 
      title: "مش بطال", 
      msg: "عديت المرحلة.. بس محتاج تركيز أكتر المرة الجاية.",
      color: "text-amber-400 drop-shadow-[0_0_8px_rgba(245,158,11,0.6)]",
      bg: "bg-amber-950/30 border border-amber-500/20",
      barColor: "bg-gradient-to-r from-amber-400 to-orange-500"
    };
    if (p >= 30) return { 
      emoji: "🤕", 
      title: "محتاج تذاكر", 
      msg: "البداية مش موفقة، بس التعويض سهل.",
      color: "text-orange-400 drop-shadow-[0_0_8px_rgba(249,115,22,0.6)]",
      bg: "bg-orange-950/30 border border-orange-500/20",
      barColor: "bg-gradient-to-r from-orange-400 to-red-400"
    };
    return { 
      emoji: "🥶", 
      title: "لسه بتسخّن", 
      msg: "النتيجة مش أحسن حاجة، محتاجين نذاكر بجد!",
      color: "text-rose-400 drop-shadow-[0_0_8px_rgba(244,63,94,0.6)]",
      bg: "bg-rose-950/30 border border-rose-500/25",
      barColor: "bg-gradient-to-r from-blue-400 to-rose-400"
    };
  };

  const mood = getMoodConfig(actualPercentage);
  const [showMistakes, setShowMistakes] = useState(false);

  return (
    <div className="w-full max-w-lg mx-auto animate-fade-in text-right">
      
      {/* mistakes Modal */}
      {showMistakes && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
          <div className="bg-[#081A3A]/95 border border-white/20 backdrop-blur-xl rounded-3xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col shadow-2xl">
             <div className="p-6 border-b border-white/10 flex justify-between items-center bg-[#071B3D]/80">
                <h3 className="text-2xl font-black text-white flex items-center gap-2">
                  <span className="text-rose-500">❌</span>
                  <span>أخطاء وقعت فيها</span>
                </h3>
                <button 
                  onClick={() => setShowMistakes(false)}
                  className="p-2 hover:bg-white/10 rounded-full text-white/70 hover:text-white transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </button>
             </div>
             
             <div className="flex-1 overflow-y-auto p-6 space-y-6 dir-rtl text-right">
                {result.details.wrongQuestions && result.details.wrongQuestions.length > 0 ? (
                  result.details.wrongQuestions.map((wq, idx) => (
                    <div key={idx} className="bg-white/5 rounded-2xl p-5 border border-white/10 hover:border-indigo-500/50 transition-colors">
                       <div className="flex gap-3 mb-3">
                         <span className="bg-[#071B3D] w-8 h-8 rounded-lg flex items-center justify-center font-bold text-[#00C8FF] border border-[#00C8FF]/20 shrink-0 text-sm">{idx + 1}</span>
                         <p className="text-white font-bold leading-relaxed">{wq.question.text}</p>
                       </div>
                       
                       <div className="grid gap-2 pr-11">
                          <div className="flex items-center gap-2 text-rose-300 font-bold bg-rose-950/20 p-3 rounded-xl border border-rose-500/25">
                             <span>☝️ إجابتك:</span>
                             <span>
                               {wq.question.type === 'TF' 
                                 ? (wq.userAnswer === 'true' ? 'صح' : 'خطأ') 
                                 : (wq.question.options ? wq.question.options[parseInt(wq.userAnswer)] : wq.userAnswer)}
                             </span>
                          </div>
                          <div className="flex items-center gap-2 text-emerald-300 font-bold bg-emerald-950/20 p-3 rounded-xl border border-emerald-500/25">
                             <span>✅ الصح:</span>
                             <span>
                               {wq.question.type === 'TF' 
                                 ? (wq.question.correctAnswer === 'true' ? 'صح' : 'خطأ') 
                                 : (wq.question.options ? wq.question.options[parseInt(wq.question.correctAnswer)] : wq.question.correctAnswer)}
                             </span>
                          </div>
                       </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-12">
                    <span className="text-6xl mb-4 block">🌟</span>
                    <p className="text-xl font-bold text-slate-350">ماشاء الله.. مفيش أي أخطاء!</p>
                  </div>
                )}
             </div>

             <div className="p-4 border-t border-white/10 bg-[#071B3D]/80">
                <button 
                 onClick={() => setShowMistakes(false)}
                 className="w-full py-4 rounded-2xl neon-glow-btn-primary font-black text-xl shadow-lg"
                >
                  تمام، فهمت
                </button>
             </div>
          </div>
        </div>
      )}

      {/* Card Container */}
      <div className="glass-card rounded-[2.5rem] shadow-2xl overflow-hidden border border-white/20 relative">
        
        {/* Top Decoration */}
        <div className={`h-32 w-full ${mood.bg} flex justify-center items-end pb-4 rounded-b-[50%] relative top-[-40px] mb-[-40px] border-b border-white/10`}>
            <div className="animate-bounce text-6xl drop-shadow-md z-10">
              {mood.emoji}
            </div>
        </div>

        <div className="px-8 pt-6 pb-10 text-center">
            
            {/* Score & Title */}
            <h2 className={`text-3xl font-black mb-2 ${mood.color} drop-shadow-sm`}>
              {mood.title}
            </h2>
            
            <div className="flex items-baseline justify-center gap-1 my-4">
              <span className="text-8xl font-black text-white tracking-tighter drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]">
                {displayScore}
              </span>
              <span className="text-2xl text-[#00C8FF] font-bold">%</span>
            </div>

            {/* Thermometer / Progress Bar */}
            <div className="relative w-full h-6 bg-slate-950/65 rounded-full overflow-hidden shadow-inner mb-2 border border-white/10">
               <div 
                  className={`h-full transition-all duration-[1500ms] ease-out rounded-full ${mood.barColor}`}
                  style={{ width: `${displayScore}%` }}
               ></div>
               {/* Scale Markers */}
               <div className="absolute inset-0 flex justify-between px-3 items-center text-[10px] font-bold text-slate-400 opacity-60 select-none">
                 <span>0</span>
                 <span>50</span>
                 <span>100</span>
               </div>
            </div>
            
            <p className="text-[#C7D4F5] font-medium text-sm min-h-[40px] px-4 leading-relaxed pr-2">
              {mood.msg}
            </p>

            {/* Stats Grid (Rounded & Cute) */}
            <div className="grid grid-cols-2 gap-4 mt-8">
               <div className="bg-emerald-950/20 rounded-2xl p-4 flex flex-col items-center border border-emerald-500/25">
                  <span className="text-2xl font-black text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.4)]">{result.details.correctCount}</span>
                  <span className="text-xs font-bold text-emerald-300 uppercase tracking-wide">إجابة صح</span>
               </div>
               <div className="bg-rose-950/20 rounded-2xl p-4 flex flex-col items-center border border-rose-500/25">
                  <span className="text-2xl font-black text-rose-450 drop-shadow-[0_0_8px_rgba(239,68,68,0.4)]">{result.details.wrongCount}</span>
                  <span className="text-xs font-bold text-rose-300 uppercase tracking-wide">إجابة غلط</span>
               </div>
            </div>

            {/* Buttons Container */}
            <div className="mt-8 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row justify-center gap-4">
                {/* Mistakes Button */}
                {result.details.wrongCount > 0 && (
                  <button 
                    onClick={() => setShowMistakes(true)}
                    className="flex-1 py-4 px-6 rounded-2xl neon-glow-btn-danger font-bold text-lg transition-all flex justify-center items-center gap-2 group shadow-lg cursor-pointer"
                  >
                    <span>أخطائك</span>
                    <span>❌</span>
                  </button>
                )}

                {/* Exam Mistakes Button - NEW */}
                {result.details.wrongCount > 0 && (
                  <button 
                    onClick={onStartMistakesExam}
                    className="flex-1 py-4 px-6 rounded-2xl neon-glow-btn-primary font-bold text-lg transition-all flex justify-center items-center gap-2 group shadow-lg cursor-pointer"
                  >
                    <span>امتحن أخطائك</span>
                    <span>📝</span>
                  </button>
                )}
              </div>

              <div className="flex justify-center">
               {/* Try Again Button */}
               <button 
                 onClick={onRestart}
                 className="py-4 px-6 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold text-lg transition-all flex justify-center items-center gap-2 group w-full shadow-md cursor-pointer"
               >
                 <span>نجرّب تاني؟</span>
                 <span className="group-hover:rotate-180 transition-transform duration-500">🔁</span>
               </button>
              </div>
            </div>

         </div>
      </div>

    </div>
  );
};

export default ResultCard;
