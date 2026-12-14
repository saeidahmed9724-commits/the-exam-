import React, { useState } from 'react';
import { StudentIdentity } from '../services/registrationService';
import { normalizeDigits, validateCommittee, validateName } from '../services/studentValidation';

interface StudentIdentityGateProps {
  onSave: (identity: StudentIdentity) => void;
}

const StudentIdentityGate: React.FC<StudentIdentityGateProps> = ({ onSave }) => {
  const [name, setName] = useState('');
  const [committee, setCommittee] = useState('');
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
    });
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-[#030817]/90 backdrop-blur-lg animate-fade-in" />

      <form
        onSubmit={submit}
        noValidate
        className="glass-panel holo-border rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl w-full max-w-md relative overflow-hidden animate-sheet-up sm:animate-card-3d-in pb-safe sm:pb-0"
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#071B3D]">
          <span className="w-12 h-1.5 rounded-full bg-[#2EA8FF]/45" />
        </div>
        <div className="bg-gradient-to-b from-[#071B3D] to-[#081A3A]/90 border-b border-[#2EA8FF]/25 p-5 sm:p-6 text-white text-center relative overflow-hidden">
          <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-[#1E6DFF] to-[#00C8FF] flex items-center justify-center text-3xl shadow-[0_0_25px_rgba(0,200,255,0.5)] animate-float-slow">
            🎓
          </div>
          <h2 className="text-2xl font-black">قبل ما تبدأ</h2>
          <p className="text-[#63D6FF] text-xs md:text-sm font-bold mt-1">
            اكتب اسمك ورقم اللجنة — بيتحفظوا مرة واحدة بس ومش هيتغيروا تاني
          </p>
        </div>

        <div className="p-6 space-y-4 text-right bg-[#071B3D]/55">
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
              className={`w-full bg-[#030817]/85 border rounded-2xl px-4 py-3.5 text-white placeholder-[#C7D4F5]/45 focus:outline-none transition-all ${
                nameError
                  ? 'border-[#FF4A70] ring-2 ring-[#FF4A70]/25'
                  : 'border-[#2EA8FF]/40 focus:border-[#00C8FF] focus:ring-2 focus:ring-[#00C8FF]/25'
              }`}
            />
            {nameError ? (
              <p className="text-[#FF4A70] text-xs font-bold mt-2">{nameError}</p>
            ) : (
              <p className="text-[#C7D4F5]/80 text-[11px] font-bold mt-1.5">حروف عربي أو إنجليزي فقط</p>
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
              placeholder="مثال: 12"
              inputMode="numeric"
              autoComplete="off"
              className={`w-full bg-[#030817]/85 border rounded-2xl px-4 py-3.5 text-white placeholder-[#C7D4F5]/45 focus:outline-none transition-all ${
                committeeError
                  ? 'border-[#FF4A70] ring-2 ring-[#FF4A70]/25'
                  : 'border-[#2EA8FF]/40 focus:border-[#00C8FF] focus:ring-2 focus:ring-[#00C8FF]/25'
              }`}
            />
            {committeeError ? (
              <p className="text-[#FF4A70] text-xs font-bold mt-2">{committeeError}</p>
            ) : (
              <p className="text-[#C7D4F5]/80 text-[11px] font-bold mt-1.5">أرقام فقط</p>
            )}
          </div>

          <button
            type="submit"
            className="w-full neon-glow-btn-primary shine-sweep rounded-2xl py-3.5 font-black text-lg cursor-pointer mt-2"
          >
            يلا نبدأ 🚀
          </button>

          <p className="text-[11px] text-[#C7D4F5]/85 font-bold text-center leading-relaxed">
            راجع الاسم ورقم اللجنة قبل ما تدوس — مش هتقدر تعدّلهم بعد كده.
          </p>
        </div>
      </form>
    </div>
  );
};

export default StudentIdentityGate;
