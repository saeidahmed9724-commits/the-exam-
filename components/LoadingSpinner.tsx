import React, { useEffect, useState } from 'react';

const LOADING_MESSAGES = [
  "جاري استلام ورقة الإجابة...",
  "المصحح يراجع التفاصيل... 🧐",
  "جاري خصم الدرجات...",
  "يتم التدقيق في الأخطاء...",
  "هل هذا أفضل ما لديك؟ 🤔",
  "جاري حساب النتيجة النهائية..."
];

const LoadingSpinner: React.FC = () => {
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center p-10 animate-fade-in text-center text-right">
      <div className="relative w-24 h-24 mb-8">
        <div className="absolute inset-0 border-4 border-slate-900 rounded-full"></div>
        <div className="absolute inset-0 border-4 border-t-[#00C8FF] rounded-full animate-spin shadow-[0_0_15px_#00C8FF]"></div>
        <div className="absolute inset-0 flex items-center justify-center text-3xl animate-bounce">
          📝
        </div>
      </div>
      <h3 className="text-xl font-bold text-white mb-2 animate-pulse drop-shadow-[0_0_10px_rgba(255,255,255,0.15)]">
        {LOADING_MESSAGES[messageIndex]}
      </h3>
    </div>
  );
};

export default LoadingSpinner;
