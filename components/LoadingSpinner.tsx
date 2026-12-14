import React, { useEffect, useState } from 'react';

const LOADING_MESSAGES = [
  "جاري استلام ورقة الإجابة...",
  "المصحح الذكي يراجع التفاصيل... 🧐",
  "جاري تحليل الدرجات بدقة...",
  "يتم التدقيق في الإجابات...",
  "لحظات وتظهر النتيجة النهائية...",
  "جاري تجهيز تقرير الأداء..."
];

const LoadingSpinner: React.FC = () => {
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 1800);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="glass-panel holo-border rounded-[2.25rem] p-10 md:p-14 max-w-md w-full mx-auto flex flex-col items-center justify-center text-center animate-pop-spring relative overflow-hidden">
      <div className="scan-beam" />

      {/* Multi-ring Cyber Gyroscope */}
      <div className="relative w-36 h-36 mb-8 flex items-center justify-center">
        {/* Outer glowing orbit */}
        <div className="absolute inset-0 rounded-full border-2 border-dashed border-[#00C8FF]/40 animate-orbit" />
        {/* Primary high-speed arc */}
        <div className="absolute inset-2 rounded-full border-4 border-transparent border-t-[#00C8FF] border-r-[#1E6DFF] animate-orbit-fast shadow-[0_0_25px_rgba(0,200,255,0.45)]" />
        {/* Counter-rotating inner arc */}
        <div className="absolute inset-5 rounded-full border-4 border-transparent border-b-[#63D6FF] border-l-[#2EA8FF] animate-orbit-reverse" />
        {/* Pulse wave */}
        <div className="absolute inset-7 rounded-full border border-[#00C8FF]/50 animate-pulse-ring" />

        {/* Center icon */}
        <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-[#1E6DFF] to-[#00C8FF] flex items-center justify-center text-3xl shadow-[0_0_25px_rgba(0,200,255,0.65)] animate-float-slow">
          📝
        </div>
      </div>

      <span className="text-[11px] font-black tracking-widest uppercase text-[#00C8FF] mb-2">
        جاري التصحيح الفوري
      </span>
      <h3 className="text-xl md:text-2xl font-black text-white min-h-[3.5rem] flex items-center justify-center drop-shadow-[0_0_12px_rgba(0,200,255,0.25)] transition-all duration-300">
        {LOADING_MESSAGES[messageIndex]}
      </h3>

      {/* Animated progress bar */}
      <div className="w-full h-2 bg-[#030817] rounded-full overflow-hidden border border-[#2EA8FF]/25 mt-4">
        <div
          className="h-full w-2/3 bg-gradient-to-r from-[#1E6DFF] via-[#00C8FF] to-[#63D6FF] rounded-full animate-gradient-flow"
          style={{ animation: 'shimmerSweep 1.6s ease-in-out infinite' }}
        />
      </div>
    </div>
  );
};

export default LoadingSpinner;
