import React from 'react';
import { createPortal } from 'react-dom';
import ThemeLogo from './ThemeLogo';

interface InfoModalProps {
  onClose: () => void;
}

const FEATURES = [
  { title: 'بنك أسئلة متجدد', desc: 'اختيار وترتيب عشوائي للأسئلة والاختيارات في كل محاولة عشان تتأكد إنك فاهم مش حافظ.' },
  { title: 'تحدي الوقت الذكي', desc: 'حدد سرعة الحل المناسبة ليك من 5 لـ 30 ثانية أو بدون وقت حسب مستواك.' },
  { title: 'تصحيح فوري وإعادة الأخطاء', desc: 'اعرف الصح من الغلط لحظياً وامتحن على أخطاءك لوحدها لحد ما تقفل الـ 100%.' },
  { title: 'ملخصات وشروحات متكاملة', desc: 'ملخصات PDF وحلول تفصيلية بالخطوات وفيديوهات شرح للمسائل العملية.' },
];

const InfoModal: React.FC<InfoModalProps> = ({ onClose }) => {
  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="absolute inset-0 bg-[#0D0102]/90 backdrop-blur-md transition-opacity animate-fade-in"
        onClick={onClose}
      />

      <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-2xl relative overflow-hidden animate-sheet-up sm:animate-card-3d-in flex flex-col max-h-[90dvh] pb-safe sm:pb-0">
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#2A0306]/90">
          <span className="w-12 h-1.5 rounded-full bg-[#FF4B4B]/45" />
        </div>

        {/* Header */}
        <div className="bg-[#2A0306]/90 border-b border-[#FF4B4B]/25 p-4 sm:p-6 text-white flex justify-between items-center">
          <div className="flex items-center gap-3 text-right">
            <ThemeLogo
              variant="icon"
              alt="EXAM COMMUNITY"
              className="w-11 h-11 rounded-2xl border border-[#FF4B4B]/40 shadow-[0_0_16px_rgba(217,13,13,0.45)] shrink-0 object-contain"
            />
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-[#E8D6D6]">دليلك الذكي للتفوق</p>
              <h2 className="text-xl sm:text-2xl font-black text-white">عن منصة "الامتحان"</h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="touch-press w-10 h-10 bg-[#0D0102]/70 hover:bg-[#D90D0D] border border-[#FF4B4B]/35 rounded-2xl flex items-center justify-center transition-all text-base font-black cursor-pointer"
            aria-label="إغلاق"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-7 overflow-y-auto text-[#E8D6D6] space-y-6 leading-relaxed text-right custom-scrollbar">
          <section className="bg-[#2A0306]/60 border border-[#FF4B4B]/25 rounded-2xl p-4 sm:p-5">
            <h3 className="text-base sm:text-lg font-black text-white mb-2 flex items-center gap-2">
              <span className="text-[#FF4B4B]">✦</span>
              <span>فكرة المنصة</span>
            </h3>
            <p className="text-sm sm:text-base text-[#E8D6D6]">
              محاكاة ذكية بتساعدك تتدرب على شكل أسئلة الامتحان الحقيقي وتقيس مستواك بدقة قبل دخول اللجنة.
            </p>
          </section>

          <section className="space-y-3">
            <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span className="text-[#FF4B4B]">✦</span>
              <span>أبرز المميزات</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FEATURES.map((f, i) => (
                <div
                  key={i}
                  className="bg-[#2A0306]/55 border border-[#FF4B4B]/20 rounded-2xl p-4 space-y-1.5"
                >
                  <h4 className="font-black text-white text-sm sm:text-base flex items-center gap-2">
                    <span className="text-white text-xs">✦</span>
                    <span>{f.title}</span>
                  </h4>
                  <p className="text-xs text-[#E8D6D6]/85 leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#FF4B4B]/20 bg-[#2A0306]/90 flex justify-center">
          <button
            onClick={onClose}
            className="touch-press main-cta-btn shine-sweep w-full sm:w-auto py-3.5 px-12 text-base cursor-pointer"
          >
            فهمت، يلا نبدأ ←
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default InfoModal;
