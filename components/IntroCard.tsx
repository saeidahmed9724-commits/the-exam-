import React, { useState } from 'react';

interface IntroCardProps {
  onComplete: () => void;
}

const FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSehC-Jd9QgxfXo4Y_Dm4XBOJJSdGvyd5iz3FirpnVm0psmzhA/viewform?embedded=true";

const IntroCard: React.FC<IntroCardProps> = ({ onComplete }) => {
  // loadCount: 0 = Initial, 1 = Form Loaded, 2+ = Submitted (Confirmation Page)
  const [loadCount, setLoadCount] = useState(0);
  
  // نفترض أنه تم الإرسال إذا تم تحميل الـ iframe أكثر من مرة (المرة الأولى للفورم، الثانية لصفحة الشكر)
  const isSubmitted = loadCount >= 2;

  const handleIframeLoad = () => {
    setLoadCount(prev => prev + 1);
  };

  return (
    <div className="w-full glass-card rounded-[2rem] overflow-hidden animate-fade-in flex flex-col h-[95vh] relative">
      
      {/* Header Area */}
      <div className="bg-[#081A3A]/90 p-5 border-b border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 z-20 shadow-lg backdrop-blur-md">
        <div>
           <h2 className="font-black text-xl text-white flex items-center gap-2">
             <span className="text-primaryAccent drop-shadow-[0_0_8px_rgba(30,109,255,0.6)]">بيانات الطالب</span>
             {!isSubmitted && (
               <span className="bg-[#00C8FF]/10 text-[#00C8FF] text-[10px] px-2.5 py-1 rounded-full border border-[#00C8FF]/30 animate-pulse font-bold">
                 مطلوب الإرسال
               </span>
             )}
           </h2>
           <p className="text-slate-300 text-xs mt-1">
             {isSubmitted 
               ? "تم استلام البيانات بنجاح. بالتوفيق في الامتحان! 🚀" 
               : "يجب ملء النموذج والضغط على (ارسال / Submit) لتفعيل زر الدخول."}
           </p>
         </div>

        <div className="flex items-center gap-3">
            {/* Status Button */}
            <button
              onClick={onComplete}
              disabled={!isSubmitted}
              className={`font-black py-2.5 px-6 rounded-xl shadow-lg transition-all flex items-center gap-2 text-sm
                ${isSubmitted 
                  ? 'neon-glow-btn-success text-white transform hover:scale-105' 
                  : 'bg-white/5 text-slate-400 cursor-not-allowed border border-white/10'}`}
            >
              {isSubmitted ? (
                <>
                  <span>دخول الامتحان</span>
                  <span>←</span>
                </>
              ) : (
                <>
                  <span>بانتظار الإرسال...</span>
                  <span className="animate-spin h-3.5 w-3.5 border-2 border-slate-400 border-t-transparent rounded-full"></span>
                </>
              )}
            </button>
        </div>
      </div>

      {/* Iframe Area */}
      <div className="flex-1 w-full bg-[#030817] relative group">
        <iframe
          src={FORM_URL}
          className="absolute inset-0 w-full h-full border-0"
          title="Google Form"
          onLoad={handleIframeLoad}
        >
          جاري التحميل...
        </iframe>
        
        {/* Helper Hint - Compact Version */}
        {!isSubmitted && loadCount > 0 && (
          <div className="absolute bottom-4 left-4 bg-[#081A3A]/95 backdrop-blur-md text-white p-3.5 rounded-2xl shadow-2xl border border-[#1E6DFF]/30 max-w-[245px] text-[11px] animate-slide-up z-20 hover:scale-105 transition-all duration-300 origin-bottom-left">
            <div className="flex items-start gap-2.5">
              <span className="text-base animate-bounce shrink-0">👇</span>
              <div>
                <p className="font-black text-[#00C8FF] mb-0.5">تنبيه هام:</p>
                <p className="leading-tight text-slate-300">
                  الامتحان هيفتح لما تضغط <strong className="text-[#00C8FF] bg-white/5 px-1.5 py-0.5 rounded mx-0.5">ارسال</strong> أو <strong className="text-[#00C8FF] bg-white/5 px-1.5 py-0.5 rounded mx-0.5">Submit</strong>
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default IntroCard;