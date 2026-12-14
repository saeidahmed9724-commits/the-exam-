import React, { useEffect, useState, useRef } from 'react';
import { ExamResult } from '../types';
import ConfettiBurst from './ConfettiBurst';

interface ResultCardProps {
  result: ExamResult;
  onRestart: () => void;
  onStartMistakesExam: () => void;
}

const SOUNDS = {
  WIN: "https://res.cloudinary.com/dcj7z3sey/video/upload/v1768332488/7324310987_tk_tcdqm3.mp3",
  LOSE: "https://res.cloudinary.com/dcj7z3sey/video/upload/v1768331203/Sad_Romance_sfioad.mp3",
  COUNTING: "https://res.cloudinary.com/dcj7z3sey/video/upload/v1768331048/Digital_counting_ad3jla.mp3"
};

const ResultCard: React.FC<ResultCardProps> = ({ result, onRestart, onStartMistakesExam }) => {
  const [displayScore, setDisplayScore] = useState(0);
  const [countingDone, setCountingDone] = useState(false);
  const actualPercentage = Math.round((result.totalScore / result.maxScore) * 100) || 0;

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

    if (start === end) {
      setCountingDone(true);
      if (countingAudioRef.current) countingAudioRef.current.pause();
      if (resultAudioRef.current) resultAudioRef.current.play().catch(() => {});
      return;
    }

    const totalDuration = 1800;
    const incrementTime = Math.max(14, totalDuration / (end || 1));

    const timer = setInterval(() => {
      start += 1;
      setDisplayScore(start);
      if (start >= end) {
        clearInterval(timer);
        setCountingDone(true);

        if (countingAudioRef.current) {
          countingAudioRef.current.pause();
          countingAudioRef.current.currentTime = 0;
        }

        if (resultAudioRef.current) {
          resultAudioRef.current.play().catch(e => console.warn("Audio blocked", e));
        }
      }
    }, incrementTime);

    return () => clearInterval(timer);
  }, [actualPercentage]);

  const getMoodConfig = (p: number) => {
    if (p >= 90) return {
      emoji: "🔥",
      title: "عبقري!",
      msg: "دماغك ألماظ.. استمر على المستوى الأسطوري ده!",
      color: "text-[#63D6FF] drop-shadow-[0_0_12px_rgba(0,200,255,0.7)]",
      ringStroke: "#00C8FF",
      barColor: "from-[#1E6DFF] via-[#00C8FF] to-[#63D6FF]"
    };
    if (p >= 75) return {
      emoji: "😎",
      title: "يا جامد!",
      msg: "أداء عالي جداً.. فاضل تكّة بسيطة وتبقى التوب.",
      color: "text-emerald-400 drop-shadow-[0_0_10px_rgba(16,185,129,0.6)]",
      ringStroke: "#10B981",
      barColor: "from-[#00C8FF] to-emerald-400"
    };
    if (p >= 50) return {
      emoji: "🙂",
      title: "مش بطال",
      msg: "عدّيت المرحلة بنجاح.. بس محتاج تركيز أكتر المرة الجاية.",
      color: "text-amber-400 drop-shadow-[0_0_10px_rgba(245,158,11,0.6)]",
      ringStroke: "#F59E0B",
      barColor: "from-amber-400 to-[#00C8FF]"
    };
    if (p >= 30) return {
      emoji: "🤕",
      title: "محتاج تذاكر",
      msg: "البداية مش موفقة، بس تقدر تمتحن على أخطائك وتعوّض فوراً.",
      color: "text-orange-400 drop-shadow-[0_0_10px_rgba(249,115,22,0.6)]",
      ringStroke: "#F97316",
      barColor: "from-[#FF4A70] to-amber-400"
    };
    return {
      emoji: "🥶",
      title: "لسه بتسخّن",
      msg: "النتيجة محتاجة مراجعة، راجع بنك الأسئلة وجرّب تاني!",
      color: "text-[#FF4A70] drop-shadow-[0_0_10px_rgba(255,74,112,0.6)]",
      ringStroke: "#FF4A70",
      barColor: "from-[#D62E51] to-[#FF4A70]"
    };
  };

  const mood = getMoodConfig(actualPercentage);
  const [showMistakes, setShowMistakes] = useState(false);

  // SVG Gauge Geometry
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (displayScore / 100) * circumference;

  return (
    <div className="w-full max-w-2xl mx-auto animate-pop-spring text-right py-2 sm:py-4 px-1 sm:px-2 pb-safe">
      <ConfettiBurst
        active={countingDone && actualPercentage >= 50}
        intensity={actualPercentage >= 85 ? 'high' : 'normal'}
      />

      {/* Mistakes Modal (Mobile Bottom Sheet / Desktop Centered Modal) */}
      {showMistakes && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#030817]/85 backdrop-blur-md animate-fade-in">
          <div className="glass-panel holo-border rounded-t-[2rem] sm:rounded-[2rem] w-full max-w-2xl max-h-[88dvh] sm:max-h-[85vh] overflow-hidden flex flex-col shadow-2xl animate-sheet-up sm:animate-card-3d-in pb-safe sm:pb-0">
            {/* Mobile Sheet Grab Handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#071B3D]/85">
              <span className="w-12 h-1.5 rounded-full bg-[#2EA8FF]/45" />
            </div>
            <div className="p-4 sm:p-6 border-b border-[#2EA8FF]/25 flex justify-between items-center bg-[#071B3D]/85">
              <h3 className="text-lg sm:text-2xl font-black text-white flex items-center gap-2.5">
                <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#FF4A70]/15 border border-[#FF4A70]/40 flex items-center justify-center text-base sm:text-lg">❌</span>
                <span>أخطاء وقعت فيها ({result.details.wrongCount})</span>
              </h3>
              <button
                onClick={() => setShowMistakes(false)}
                className="touch-press p-2 sm:p-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-white/70 hover:text-white transition-all cursor-pointer hover:rotate-90"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 sm:space-y-4 text-right custom-scrollbar">
              {result.details.wrongQuestions && result.details.wrongQuestions.length > 0 ? (
                result.details.wrongQuestions.map((wq, idx) => (
                  <div key={idx} className="bg-[#081A3A]/75 rounded-2xl p-4 sm:p-5 border border-[#2EA8FF]/20 hover:border-[#00C8FF]/45 transition-colors">
                    <div className="flex gap-3 mb-3 items-start">
                      <span className="bg-[#071B3D] w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center font-black text-[#00C8FF] border border-[#00C8FF]/30 shrink-0 text-xs sm:text-sm">
                        {idx + 1}
                      </span>
                      <p className="text-sm sm:text-base text-white font-bold leading-relaxed">{wq.question.text}</p>
                    </div>

                    <div className="grid gap-2 sm:gap-2.5 pr-9 sm:pr-11">
                      <div className="flex items-center gap-2 text-[#FF4A70] font-bold bg-[#FF4A70]/10 p-2.5 sm:p-3 rounded-xl border border-[#FF4A70]/30 text-xs sm:text-sm">
                        <span>☝️ إجابتك:</span>
                        <span>
                          {wq.userAnswer === 'TIMEOUT'
                            ? 'انتهى الوقت'
                            : !wq.userAnswer
                              ? 'لم يتم الإجابة'
                              : wq.question.type === 'TF'
                                ? (wq.userAnswer === 'true' ? 'صح' : 'خطأ')
                                : (wq.question.options ? wq.question.options[parseInt(wq.userAnswer)] : wq.userAnswer)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-emerald-300 font-bold bg-emerald-500/10 p-2.5 sm:p-3 rounded-xl border border-emerald-500/30 text-xs sm:text-sm">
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
                  <span className="text-6xl mb-4 block animate-float-slow">🌟</span>
                  <p className="text-xl font-black text-[#63D6FF]">ماشاء الله.. مفيش أي أخطاء!</p>
                </div>
              )}
            </div>

            <div className="p-3.5 sm:p-4 border-t border-[#2EA8FF]/20 bg-[#071B3D]/90">
              <button
                onClick={() => setShowMistakes(false)}
                className="touch-press w-full py-3.5 rounded-2xl neon-glow-btn-primary shine-sweep font-black text-base sm:text-lg cursor-pointer"
              >
                تمام، فهمت 👍
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Result Card */}
      <div className="glass-panel holo-border rounded-3xl sm:rounded-[2.5rem] p-5 sm:p-8 md:p-10 relative overflow-hidden">
        {/* Ambient corner glow */}
        <div
          className="absolute -top-24 -right-24 w-64 h-64 rounded-full blur-[90px] opacity-35 pointer-events-none"
          style={{ background: `radial-gradient(circle, ${mood.ringStroke}, transparent 70%)` }}
        />

        <div className="relative z-10 flex flex-col items-center text-center">
          {/* Floating Mood Badge */}
          <div className="relative mb-2 sm:mb-3">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl bg-[#081A3A] border border-[#2EA8FF]/40 flex items-center justify-center text-4xl sm:text-5xl shadow-[0_0_30px_rgba(0,200,255,0.3)] animate-float-slow">
              {mood.emoji}
            </div>
          </div>

          <h2 className={`text-2xl sm:text-3xl md:text-4xl font-black mb-1 ${mood.color}`}>
            {mood.title}
          </h2>
          <p className="text-[#C7D4F5] font-medium text-xs sm:text-sm md:text-base max-w-md mb-5 sm:mb-7">
            {mood.msg}
          </p>

          {/* Animated SVG Radial Gauge */}
          <div className="relative w-40 h-40 sm:w-52 sm:h-52 flex items-center justify-center mb-5 sm:mb-6">
            <div className="absolute inset-0 rounded-full border border-dashed border-[#00C8FF]/25 animate-orbit" />

            <svg className="w-36 h-36 sm:w-48 sm:h-48 -rotate-90 drop-shadow-[0_0_20px_rgba(0,200,255,0.35)]" viewBox="0 0 200 200">
              <circle
                cx="100"
                cy="100"
                r={radius}
                stroke="rgba(46, 168, 255, 0.14)"
                strokeWidth="14"
                fill="rgba(3, 8, 23, 0.65)"
              />
              <circle
                cx="100"
                cy="100"
                r={radius}
                stroke={mood.ringStroke}
                strokeWidth="14"
                strokeLinecap="round"
                fill="transparent"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                style={{ transition: 'stroke-dashoffset 80ms linear' }}
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="flex items-baseline gap-0.5">
                <span className="text-4xl sm:text-5xl md:text-6xl font-black text-white tracking-tight">
                  {displayScore}
                </span>
                <span className="text-xl sm:text-2xl font-black text-[#00C8FF]">%</span>
              </div>
              <span className="text-[10px] sm:text-[11px] font-black text-[#C7D4F5]/75 mt-0.5 sm:mt-1">
                {result.totalScore} من {result.maxScore}
              </span>
            </div>
          </div>

          {/* Linear Progress Thermometer */}
          <div className="w-full max-w-md mb-5 sm:mb-7">
            <div className="relative w-full h-3 sm:h-3.5 bg-[#030817] rounded-full overflow-hidden border border-[#2EA8FF]/25">
              <div
                className={`h-full bg-gradient-to-r ${mood.barColor} rounded-full transition-all duration-300 shadow-[0_0_12px_rgba(0,200,255,0.6)]`}
                style={{ width: `${displayScore}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-black text-[#C7D4F5]/60 mt-1.5 px-1">
              <span>0%</span>
              <span>النجاح 50%</span>
              <span>100%</span>
            </div>
          </div>

          {/* Telemetry Stats Grid */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 w-full mb-6 sm:mb-8">
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3 sm:p-4 flex flex-col items-center hover:-translate-y-1 transition-transform">
              <span className="text-xl sm:text-3xl font-black text-emerald-400">{result.details.correctCount}</span>
              <span className="text-[10px] sm:text-[11px] font-bold text-emerald-300 mt-0.5 sm:mt-1">صح ✅</span>
            </div>
            <div className="bg-[#FF4A70]/10 border border-[#FF4A70]/30 rounded-2xl p-3 sm:p-4 flex flex-col items-center hover:-translate-y-1 transition-transform">
              <span className="text-xl sm:text-3xl font-black text-[#FF4A70]">{result.details.wrongCount}</span>
              <span className="text-[10px] sm:text-[11px] font-bold text-[#FF4A70]/90 mt-0.5 sm:mt-1">غلط ❌</span>
            </div>
            <div className="bg-[#1E6DFF]/15 border border-[#00C8FF]/35 rounded-2xl p-3 sm:p-4 flex flex-col items-center hover:-translate-y-1 transition-transform">
              <span className="text-xl sm:text-3xl font-black text-[#63D6FF]">{result.maxScore}</span>
              <span className="text-[10px] sm:text-[11px] font-bold text-[#C7D4F5] mt-0.5 sm:mt-1">الكلية 🎯</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col gap-3 sm:gap-3.5 w-full">
            {result.details.wrongCount > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
                <button
                  onClick={() => setShowMistakes(true)}
                  className="touch-press py-3.5 sm:py-4 px-3 sm:px-6 rounded-2xl neon-glow-btn-danger shine-sweep font-black text-sm sm:text-lg flex justify-center items-center gap-1.5 sm:gap-2 cursor-pointer"
                >
                  <span>عرض أخطائك</span>
                  <span>❌</span>
                </button>
                <button
                  onClick={onStartMistakesExam}
                  className="touch-press py-3.5 sm:py-4 px-3 sm:px-6 rounded-2xl neon-glow-btn-primary shine-sweep shine-auto font-black text-sm sm:text-lg flex justify-center items-center gap-1.5 sm:gap-2 cursor-pointer"
                >
                  <span>امتحن أخطائك</span>
                  <span>📝</span>
                </button>
              </div>
            )}

            <button
              onClick={onRestart}
              className="touch-press py-3.5 sm:py-4 px-6 rounded-2xl bg-[#081A3A]/80 hover:bg-[#1E6DFF]/20 border border-[#2EA8FF]/35 hover:border-[#00C8FF] text-white font-black text-base sm:text-lg transition-all flex justify-center items-center gap-2.5 group w-full cursor-pointer"
            >
              <span>نجرّب تاني؟</span>
              <span className="group-hover:rotate-180 transition-transform duration-500">🔁</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResultCard;
