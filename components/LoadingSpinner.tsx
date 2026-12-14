import React, { useEffect, useState } from 'react';

const LOADING_MESSAGES = [
  "جاري استلام ورقة الإجابة...",
  "المصحح الذكي يراجع التفاصيل...",
  "جاري تحليل الدرجات بدقة...",
  "يتم التدقيق في الإجابات...",
  "لحظات وتظهر النتيجة النهائية...",
];

const LoadingSpinner: React.FC = () => {
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 1700);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="red-glass-panel holo-border rounded-2xl p-8 sm:p-14 max-w-md w-full mx-auto flex flex-col items-center justify-center text-center animate-pop-spring relative overflow-hidden">
      <div className="scan-beam" />

      {/* Multi-ring Crimson Gyroscope */}
      <div className="relative w-32 h-32 sm:w-36 sm:h-36 mb-7 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full border-2 border-dashed border-[#FF4B4B]/40 animate-orbit" />
        <div className="absolute inset-2 rounded-full border-4 border-transparent border-t-[#FF4B4B] border-r-[#D90D0D] animate-orbit-fast shadow-[0_0_25px_rgba(255,75,75,0.45)]" />
        <div className="absolute inset-5 rounded-full border-4 border-transparent border-b-[#F4F0F0] border-l-[#D90D0D] animate-orbit-reverse" />

        <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center shadow-[0_0_28px_rgba(255,75,75,0.6)] animate-float-slow">
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7 sm:w-8 sm:h-8">
            <path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z" />
          </svg>
        </div>
      </div>

      <span className="text-xs font-medium text-[#E8D6D6] mb-1.5">
        جاري التصحيح الفوري
      </span>
      <h3 className="text-xl sm:text-2xl font-black text-white min-h-[3rem] flex items-center justify-center">
        {LOADING_MESSAGES[messageIndex]}
      </h3>

      <div className="w-full h-2 bg-[#0D0102] rounded-full overflow-hidden border border-[#FF4B4B]/30 mt-5">
        <div
          className="h-full w-2/3 bg-gradient-to-r from-[#8A0A0A] via-[#D90D0D] to-[#FF4B4B] rounded-full"
          style={{ animation: 'shimmerSweep 1.5s ease-in-out infinite' }}
        />
      </div>
    </div>
  );
};

export default LoadingSpinner;
