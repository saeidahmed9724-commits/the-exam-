import React, { useState } from 'react';
import ThemeLogo from './ThemeLogo';
import { StudentBranchChoice, StudentIdentity } from '../services/registrationService';
import { normalizeDigits, validateCommittee, validateName } from '../services/studentValidation';

interface StudentIdentityGateProps {
  onSave: (identity: StudentIdentity) => void;
  initialIdentity?: StudentIdentity | null;
  onCancel?: () => void;
}

const StudentIdentityGate: React.FC<StudentIdentityGateProps> = ({
  onSave,
  initialIdentity = null,
  onCancel,
}) => {
  const isEditMode = Boolean(onCancel && initialIdentity);
  const [name, setName] = useState(initialIdentity?.name || '');
  const [committee, setCommittee] = useState(initialIdentity?.committee || '');
  const [branch, setBranch] = useState<StudentBranchChoice | null>(initialIdentity?.branch ?? null);
  const [nameError, setNameError] = useState('');
  const [committeeError, setCommitteeError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const nameProblem = validateName(name);
    const committeeProblem = validateCommittee(committee);
    setNameError(nameProblem ?? '');
    setCommitteeError(committeeProblem ?? '');
    if (nameProblem || committeeProblem) return;
    onSave({
      name: name.trim().replace(/\s+/g, ' '),
      committee: normalizeDigits(committee.trim()),
      branch,
      id: isEditMode ? initialIdentity?.id ?? null : null,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onCancel}
    >
      <div className="absolute inset-0 bg-[#0D0102]/92 backdrop-blur-lg animate-fade-in" />

      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        noValidate
        className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md relative overflow-hidden animate-sheet-up sm:animate-card-3d-in pb-safe sm:pb-0"
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#2A0306]">
          <span className="w-12 h-1.5 rounded-full bg-[#FF4B4B]/45" />
        </div>

        <div className="bg-gradient-to-b from-[#2A0306] to-[#0D0102]/90 border-b border-[#FF4B4B]/25 p-5 sm:p-6 text-white text-center relative overflow-hidden">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="absolute top-3.5 left-3.5 p-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/35 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
              title="إغلاق"
            >
              ✕
            </button>
          )}
          <ThemeLogo
            variant="icon"
            alt="EXAM COMMUNITY"
            className="w-16 h-16 mx-auto mb-2.5 rounded-2xl border border-[#FF4B4B]/50 shadow-[0_0_24px_rgba(217,13,13,0.5)] object-contain"
          />
          <p className="text-xs font-medium text-[#E8D6D6]">
            {isEditMode ? 'تحديث الاسم ورقم اللجنة فقط' : 'تسجيل الدخول السريع'}
          </p>
          <h2 className="text-2xl font-black text-white mt-0.5">
            {isEditMode ? 'تعديل بياناتك' : 'قبل ما تبدأ'}
          </h2>
          <p className="text-[#E8D6D6]/85 text-xs font-medium mt-1">
            {isEditMode
              ? 'عدّل اسمك أو رقم لجنتك مع الحفاظ على سجل امتحاناتك'
              : 'اكتب اسمك ورقم اللجنة — وتقدر تعدّلهم بعدين من بروفايلك'}
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-4 text-right bg-[#0D0102]/75">
          <div>
            <label className="block text-sm font-black text-white mb-2">الاسم بالكامل</label>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError('');
              }}
              placeholder="اكتب اسمك الكامل"
              autoComplete="off"
              className={`w-full bg-[#2A0306]/75 border rounded-2xl px-4 py-3.5 text-white placeholder-[#E8D6D6]/45 focus:outline-none transition-all ${
                nameError
                  ? 'border-[#FF4B4B] ring-2 ring-[#FF4B4B]/30'
                  : 'border-[#FF4B4B]/30 focus:border-[#FF4B4B] focus:ring-2 focus:ring-[#FF4B4B]/25'
              }`}
            />
            {nameError ? (
              <p className="text-[#FF4B4B] text-xs font-bold mt-2">{nameError}</p>
            ) : (
              <p className="text-[#E8D6D6]/75 text-[11px] font-bold mt-1.5">حروف عربي أو إنجليزي فقط</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-black text-white mb-2">رقم اللجنة</label>
            <input
              value={committee}
              onChange={(e) => {
                setCommittee(e.target.value);
                setCommitteeError('');
              }}
              placeholder="من 1 لـ 26"
              inputMode="numeric"
              autoComplete="off"
              className={`w-full bg-[#2A0306]/75 border rounded-2xl px-4 py-3.5 text-white placeholder-[#E8D6D6]/45 focus:outline-none transition-all ${
                committeeError
                  ? 'border-[#FF4B4B] ring-2 ring-[#FF4B4B]/30'
                  : 'border-[#FF4B4B]/30 focus:border-[#FF4B4B] focus:ring-2 focus:ring-[#FF4B4B]/25'
              }`}
            />
            {committeeError ? (
              <p className="text-[#FF4B4B] text-xs font-bold mt-2">{committeeError}</p>
            ) : (
              <p className="text-[#E8D6D6]/75 text-[11px] font-bold mt-1.5">رقم اللجنة من 1 لـ 26</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-black text-white mb-2">
              الشعبة <span className="text-[11px] font-bold text-[#E8D6D6]/65">(للفرقة الثالثة)</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'BANKS', label: '🏦 شعبة بنوك' },
                  { id: 'PROJECTS', label: '🏭 مشروعات' },
                  { id: 'OTHER', label: '📚 صف آخر' },
                ] as { id: StudentBranchChoice; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBranch((prev) => (prev === opt.id ? null : opt.id))}
                  className={`touch-press px-2 py-2.5 rounded-xl text-[11px] sm:text-xs font-black border transition-all cursor-pointer ${
                    branch === opt.id
                      ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_0_12px_rgba(255,75,75,0.4)]'
                      : 'bg-[#2A0306]/65 text-[#E8D6D6] border-[#FF4B4B]/25 hover:border-[#FF4B4B]/60'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[#E8D6D6]/70 text-[11px] font-bold mt-1.5">
              بتساعدنا نرتبلك الكويزات ومواعيد الكالندر تلقائياً حسب شعبتك
            </p>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              className="flex-1 touch-press main-cta-btn shine-sweep py-3.5 text-base sm:text-lg cursor-pointer"
            >
              {isEditMode ? 'حفظ التعديلات ←' : 'يلا نبدأ ←'}
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-3.5 rounded-2xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs sm:text-sm font-black text-[#E8D6D6] hover:text-white cursor-pointer"
              >
                إلغاء
              </button>
            )}
          </div>

          {!isEditMode && (
            <p className="text-[11px] text-[#E8D6D6]/75 font-bold text-center leading-relaxed">
              راجع الاسم ورقم اللجنة — ويمكنك تعديلهما لاحقاً من الرئيسية أو البروفايل.
            </p>
          )}
        </div>
      </form>
    </div>
  );
};

export default StudentIdentityGate;
