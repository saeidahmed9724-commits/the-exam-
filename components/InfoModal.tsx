import React from 'react';

interface InfoModalProps {
  onClose: () => void;
}

const InfoModal: React.FC<InfoModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-slate-950/85 backdrop-blur-md transition-opacity animate-fade-in"
        onClick={onClose}
      ></div>

      {/* Modal Content */}
      <div className="bg-[#081A3A]/95 border border-white/10 backdrop-blur-xl rounded-3xl shadow-2xl w-full max-w-2xl relative overflow-hidden animate-enter-card flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-[#071B3D]/90 border-b border-white/10 p-6 text-white flex justify-between items-center">
          <div className="flex items-center gap-3">
            <span className="text-3xl bg-[#00C8FF]/10 p-2 rounded-xl border border-[#00C8FF]/20">💡</span>
            <div className="text-right">
              <h2 className="text-2xl font-black">عن منصة "الامتحان"</h2>
              <p className="text-[#00C8FF] text-sm font-bold opacity-90">دليلك الذكي للتفوق</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-10 h-10 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full flex items-center justify-center transition-colors text-xl font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 md:p-8 overflow-y-auto text-slate-300 space-y-8 leading-relaxed text-right dir-rtl">
          
          {/* Section 1: The Idea */}
          <section>
            <h3 className="text-xl font-black text-[#00C8FF] mb-3 flex items-center gap-2">
              <span>🎯</span>
              <span>فكرة المنصة</span>
            </h3>
            <p className="text-slate-200 bg-white/5 p-4 rounded-xl border border-white/10">
              ده مش مجرد امتحان عادي، دي **محاكاة ذكية** بتساعدك تتدرب على شكل الأسئلة قبل الامتحان الحقيقي. 
              هدفنا إنك تدخل الامتحان وأنت واثق في نفسك 100% ومجرب كل أنواع الأسئلة.
            </p>
          </section>

          {/* Section 2: Features */}
          <section>
            <h3 className="text-xl font-black text-[#00C8FF] mb-4 flex items-center gap-2">
              <span>🚀</span>
              <span>المميزات الجديدة</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-right">
              <div className="bg-white/5 border border-white/10 p-4 rounded-xl shadow-sm hover:border-[#00C8FF]/45 transition-colors">
                <span className="text-2xl block mb-2">🎲</span>
                <h4 className="font-extrabold text-white mb-1">بنك أسئلة عشوائي</h4>
                <p className="text-sm text-slate-400">في كل مرة بتمتحن، النظام بيختار لك مجموعة أسئلة مختلفة وبيرتب الاختيارات بشكل عشوائي عشان يضمن إنك فاهم مش حافظ.</p>
              </div>

              <div className="bg-white/5 border border-white/10 p-4 rounded-xl shadow-sm hover:border-[#00C8FF]/45 transition-colors">
                <span className="text-2xl block mb-2">⏱️</span>
                <h4 className="font-extrabold text-white mb-1">تحدي الوقت</h4>
                <p className="text-sm text-slate-400">أنت اللي بتحدد صعوبة الامتحان! تقدر تضبط وقت السؤال (15، 20، أو 30 ثانية) عشان تدرب نفسك على الحل السريع.</p>
              </div>

              <div className="bg-white/5 border border-white/10 p-4 rounded-xl shadow-sm hover:border-[#00C8FF]/45 transition-colors">
                <span className="text-2xl block mb-2">📊</span>
                <h4 className="font-extrabold text-white mb-1">أنظمة امتحانات مرنة</h4>
                <p className="text-sm text-slate-400">عاوز تركز على الاختيارات بس؟ ولا صح وغلط؟ ولا امتحان شامل؟ تقدر تختار النظام اللي يريحك.</p>
              </div>

              <div className="bg-white/5 border border-white/10 p-4 rounded-xl shadow-sm hover:border-[#00C8FF]/45 transition-colors">
                <span className="text-2xl block mb-2">🤖</span>
                <h4 className="font-extrabold text-white mb-1">تصحيح فوري</h4>
                <p className="text-sm text-slate-400">بمجرد ما تختار، هتعرف إجابتك صح ولا غلط فوراً، وفي النهاية هتشوف تقييم شامل لمستواك.</p>
              </div>
            </div>
          </section>

           {/* Section 3: Advice */}
           <section className="bg-amber-950/15 border border-amber-500/25 rounded-2xl p-5">
             <h3 className="text-lg font-black text-amber-400 mb-2 flex items-center gap-2">
               <span>💡</span>
               <span>نصيحة ليك</span>
             </h3>
             <p className="text-slate-300 text-sm">
               متاخدش الدرجة على أعصابك، الغرض إنك تغلط هنا عشان متغلطش في الامتحان الحقيقي. كرر المحاولة أكتر من مرة لحد ما تقفل الدرجة!
             </p>
           </section>

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 bg-[#071B3D]/90 flex justify-center">
          <button 
            onClick={onClose}
            className="neon-glow-btn-primary font-black py-4 px-10 rounded-2xl shadow-lg cursor-pointer"
          >
            فهمت، يلا نبدأ! 🚀
          </button>
        </div>
      </div>
    </div>
  );
};

export default InfoModal;
