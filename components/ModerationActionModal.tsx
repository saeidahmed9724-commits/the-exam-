import React, { useState } from 'react';

interface ModerationActionModalProps {
  mode: 'warn' | 'ban' | 'identity_fix';
  studentName: string;
  committee: string;
  busy?: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}

export const DEFAULT_IDENTITY_FIX_REASON =
  'الاسم أو رقم اللجنة المسجل على الموقع غير صحيح. عدّل بياناتك من البروفايل ← تعديل بياناتك خلال يومين من الآن، وإلا هيتوقف حسابك تلقائياً.';

const PRESET_REASONS = [
  'مخالفة قواعد الامتحان والتدريب',
  'استخدام اسم أو بيانات غير لائقة',
  'تكرار محاولات الغش أو التلاعب في التحديات',
  'إساءة استخدام موارد المنصة أو إزعاج الطلاب',
];

const ModerationActionModal: React.FC<ModerationActionModalProps> = ({
  mode,
  studentName,
  committee,
  busy = false,
  onConfirm,
  onClose,
}) => {
  const [reason, setReason] = useState(mode === 'identity_fix' ? DEFAULT_IDENTITY_FIX_REASON : '');
  const [errMsg, setErrMsg] = useState('');

  const isBan = mode === 'ban';
  const isFix = mode === 'identity_fix';
  const title = isBan
    ? 'حظر الطالب من الموقع'
    : isFix
    ? 'تحذير تصحيح البيانات (يومين)'
    : 'إرسال تحذير بالحظر النهائي';
  const explain = isBan
    ? 'سيتم منع هذا الطالب من فتح أي امتحان أو صفحة في الموقع فوراً، وستظهر له شاشة الحظر بالسبب المكتوب أدناه.'
    : isFix
    ? 'سيظهر للطالب تحذير عند فتح الموقع إن اسمه أو رقم لجنته غلط، ومهلة يومين يعدّلهم من «تعديل بياناتك». لو عدّلهم التحذير بيتشال لوحده، ولو ماعدلش هيتوقف حسابه تلقائياً.'
    : 'سيظهر تحذير رسمي ملفت للطالب عند فتح الموقع يوضح له السبب ويطلب منه تأكيد قراءته والالتزام قبل المتابعة.';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reason.trim();
    if (!clean) {
      setErrMsg('اكتب السبب الواضح الذي سيظهر للطالب أولاً.');
      return;
    }
    onConfirm(clean);
  };

  return (
    <div
      className="fixed inset-0 z-[160] bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in text-right"
      dir="rtl"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 pb-safe sm:pb-6 space-y-4 animate-sheet-up sm:animate-card-3d-in"
      >
        <div className="sm:hidden w-12 h-1.5 rounded-full bg-[#FF4B4B]/45 mx-auto" />

        <div className="flex items-start justify-between gap-2 border-b border-[#FF4B4B]/20 pb-3">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span>{isBan ? '🚫' : '⚠️'}</span>
              <span>{title}</span>
            </h3>
            <p className="text-xs text-[#E8D6D6]/80 font-bold">
              الطالب: <span className="text-white">{studentName}</span> · لجنة #{committee}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-[#2A0306] text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
          >
            ✕
          </button>
        </div>

        <p className="text-xs text-[#E8D6D6]/85 leading-relaxed bg-[#2A0306]/55 border border-[#FF4B4B]/20 rounded-xl p-3">
          {explain}
        </p>

        <div className="space-y-2">
          <label className="block text-xs font-black text-white">
            {isBan
              ? 'سبب الحظر (يظهر للطالب):'
              : isFix
              ? 'نص التحذير (يظهر للطالب):'
              : 'سبب التحذير بالحظر (يظهر للطالب):'}
          </label>
          <textarea
            rows={3}
            autoFocus
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (errMsg) setErrMsg('');
            }}
            placeholder="مثال: استخدام لغة غير لائقة أو محاولة التحايل على نظام الاختبار..."
            className="w-full p-3 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-white placeholder:text-[#E8D6D6]/65 text-xs sm:text-sm focus:outline-none focus:border-[#FF4B4B]"
          />
          {errMsg && <p className="text-xs font-bold text-[#FF4B4B]">{errMsg}</p>}
        </div>

        <div className={`space-y-1.5 ${isFix ? 'hidden' : ''}`}>
          <span className="block text-[11px] font-bold text-[#E8D6D6]/70">أسباب جاهزة سريعة:</span>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setReason(preset);
                  setErrMsg('');
                }}
                className="px-2.5 py-1 rounded-lg bg-[#2A0306]/80 hover:bg-[#6E0508] border border-[#FF4B4B]/25 text-[10px] sm:text-[11px] font-bold text-[#E8D6D6] cursor-pointer transition-colors"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <button
            type="submit"
            disabled={busy}
            className={`flex-1 touch-press py-3 rounded-xl text-xs sm:text-sm font-black cursor-pointer disabled:opacity-50 transition-all ${
              isBan
                ? 'bg-[#D90D0D] hover:bg-[#FF4B4B] text-white shadow-[0_0_20px_rgba(217,13,13,0.45)]'
                : 'main-cta-btn'
            }`}
          >
            {busy
              ? 'جاري التنفيذ...'
              : isBan
              ? '🚫 تأكيد حظر الطالب ←'
              : isFix
              ? '⚠️ إرسال التحذير (مهلة يومين) ←'
              : '⚠️ إرسال التحذير الآن ←'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-3 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/30 text-xs font-black text-[#E8D6D6] hover:text-white cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      </form>
    </div>
  );
};

export default ModerationActionModal;
