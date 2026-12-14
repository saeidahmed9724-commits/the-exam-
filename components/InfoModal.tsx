import React from 'react';

interface InfoModalProps {
  onClose: () => void;
}

const FEATURES = [
  {
    icon: '🎲',
    title: 'بنك أسئلة عشوائي',
    desc: 'في كل مرة بتمتحن، النظام بيختار لك مجموعة أسئلة مختلفة وبيرتب الاختيارات عشوائياً عشان تتأكد إنك فاهم مش حافظ.',
  },
  {
    icon: '⏱️',
    title: 'تحدي الوقت الذكي',
    desc: 'أنت اللي بتحدد صعوبة الامتحان! اضبط مؤقت كل سؤال (من 5 لـ 30 ثانية أو بدون وقت) ودرب نفسك على سرعة الحل.',
  },
  {
    icon: '📊',
    title: 'أنظمة امتحانات مرنة',
    desc: 'عاوز تركز على الاختيارات بس؟ ولا صح وغلط؟ ولا امتحان شامل مع المقالي؟ اختار النظام اللي يناسب مذاكرتك.',
  },
  {
    icon: '🤖',
    title: 'تصحيح فوري وإعادة الأخطاء',
    desc: 'بمجرد ما تختار، بتعرف الصح من الغلط فوراً بتأثيرات واضحة، وفي النهاية تقدر تمتحن على أخطاءك لوحدها!',
  },
];

const InfoModal: React.FC<InfoModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="absolute inset-0 bg-[#030817]/85 backdrop-blur-md transition-opacity animate-fade-in"
        onClick={onClose}
      />

      <div className="glass-panel holo-border rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl w-full max-w-2xl relative overflow-hidden animate-sheet-up sm:animate-card-3d-in flex flex-col max-h-[90dvh] pb-safe sm:pb-0">
        {/* Mobile Grab Handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#071B3D]/90">
          <span className="w-12 h-1.5 rounded-full bg-[#2EA8FF]/45" />
        </div>
        {/* Header */}
        <div className="bg-[#071B3D]/90 border-b border-[#2EA8FF]/25 p-4 sm:p-6 text-white flex justify-between items-center relative">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#1E6DFF] to-[#00C8FF] flex items-center justify-center text-2xl shadow-[0_0_20px_rgba(0,200,255,0.45)] animate-float-slow">
              💡
            </div>
            <div className="text-right">
              <h2 className="text-2xl font-black text-white">عن منصة "الامتحان"</h2>
              <p className="text-[#63D6FF] text-xs md:text-sm font-bold">دليلك الذكي للتفوق والمحاكاة</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 bg-white/5 hover:bg-[#FF4A70]/20 border border-white/15 hover:border-[#FF4A70]/50 rounded-2xl flex items-center justify-center transition-all text-lg font-bold cursor-pointer hover:rotate-90"
            aria-label="إغلاق"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 md:p-8 overflow-y-auto text-[#C7D4F5] space-y-6 leading-relaxed text-right custom-scrollbar">
          <section className="bg-[#081A3A]/70 border border-[#2EA8FF]/25 rounded-2xl p-5 relative overflow-hidden">
            <h3 className="text-lg font-black text-[#00C8FF] mb-2 flex items-center gap-2">
              <span>🎯</span>
              <span>فكرة المنصة</span>
            </h3>
            <p className="text-white/95 text-sm md:text-base leading-relaxed">
              ده مش مجرد امتحان عادي، دي <strong className="text-[#63D6FF]">محاكاة تفاعلية ذكية</strong> بتساعدك تتدرب على شكل الأسئلة قبل الامتحان الحقيقي عشان تدخل اللجنة وأنت واثق في نفسك 100%.
            </p>
          </section>

          <section>
            <h3 className="text-lg font-black text-[#00C8FF] mb-3 flex items-center gap-2">
              <span>🚀</span>
              <span>المميزات والتطويرات</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-right">
              {FEATURES.map((f, i) => (
                <div
                  key={i}
                  className="bg-[#081A3A]/65 border border-[#2EA8FF]/20 hover:border-[#00C8FF]/55 p-4 rounded-2xl transition-all duration-300 hover:-translate-y-1 shadow-lg"
                >
                  <span className="text-2xl block mb-2">{f.icon}</span>
                  <h4 className="font-black text-white mb-1 text-base">{f.title}</h4>
                  <p className="text-xs text-[#C7D4F5]/80 leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-[#1E6DFF]/10 border border-[#00C8FF]/30 rounded-2xl p-5">
            <h3 className="text-base font-black text-[#63D6FF] mb-1.5 flex items-center gap-2">
              <span>🔥</span>
              <span>نصيحة ليك</span>
            </h3>
            <p className="text-[#C7D4F5] text-sm">
              متاخدش الدرجة على أعصابك؛ الغرض إنك تغلط هنا عشان متغلطش في الامتحان الحقيقي. كرر المحاولة وامتحن على أخطاءك لحد ما تقفل الـ 100%!
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#2EA8FF]/20 bg-[#071B3D]/90 flex justify-center">
          <button
            onClick={onClose}
            className="neon-glow-btn-primary shine-sweep font-black py-3.5 px-12 rounded-2xl cursor-pointer text-base"
          >
            فهمت، يلا نبدأ! 🚀
          </button>
        </div>
      </div>
    </div>
  );
};

export default InfoModal;
