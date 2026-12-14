import React, { useState } from 'react';
import { StudentIdentity } from '../services/registrationService';
import { normalizeDigits, validateCommittee, validateName } from '../services/studentValidation';

interface StudentIdentityGateProps {
  onSave: (identity: StudentIdentity) => void;
}

/**
 * Asked once per device: the student writes his name and his committee number
 * (رقم اللجنة). It is saved in this browser so he never types it again, and
 * there is no way to change it from the site. Nothing gets through until the
 * name is letters only and the committee number is digits only.
 */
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
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md animate-fade-in"></div>

      <form
        onSubmit={submit}
        noValidate
        className="bg-[#081A3A]/95 border border-white/10 backdrop-blur-xl rounded-3xl shadow-2xl w-full max-w-md relative overflow-hidden animate-enter-card"
      >
        <div className="bg-[#071B3D]/90 border-b border-white/10 p-6 text-white text-center">
          <div className="text-4xl mb-2">🎓</div>
          <h2 className="text-2xl font-black">قبل ما تبدأ</h2>
          <p className="text-[#00C8FF] text-sm font-bold opacity-90 mt-1">
            اكتب اسمك ورقم اللجنة — بيتحفظوا مرة واحدة بس ومش هيتغيروا تاني
          </p>
        </div>

        <div className="p-6 space-y-4 text-right">
          <div>
            <label className="block text-sm font-bold text-[#C7D4F5] mb-2">الاسم</label>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError('');
              }}
              placeholder="اسمك الكامل"
              autoComplete="off"
              className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none ${
                nameError ? 'border-[#FF4A70]/70' : 'border-white/10 focus:border-[#00C8FF]/60'
              }`}
            />
            {nameError ? (
              <p className="text-[#FF4A70] text-xs font-bold mt-2">{nameError}</p>
            ) : (
              <p className="text-slate-500 text-[11px] font-bold mt-2">حروف عربي أو إنجليزي بس</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-bold text-[#C7D4F5] mb-2">رقم اللجنة</label>
            <input
              value={committee}
              onChange={(e) => {
                setCommittee(e.target.value);
                setCommitteeError('');
              }}
              placeholder="رقم اللجنة"
              inputMode="numeric"
              autoComplete="off"
              className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none ${
                committeeError ? 'border-[#FF4A70]/70' : 'border-white/10 focus:border-[#00C8FF]/60'
              }`}
            />
            {committeeError ? (
              <p className="text-[#FF4A70] text-xs font-bold mt-2">{committeeError}</p>
            ) : (
              <p className="text-slate-500 text-[11px] font-bold mt-2">أرقام بس</p>
            )}
          </div>

          <button
            type="submit"
            className="w-full neon-glow-btn-primary rounded-xl py-3 font-black text-lg"
          >
            يلا نبدأ
          </button>

          <p className="text-[11px] text-slate-400 font-bold text-center leading-relaxed">
            راجع الاسم ورقم اللجنة قبل ما تدوس — مش هتقدر تعدّلهم بعد كده.
          </p>
        </div>
      </form>
    </div>
  );
};

export default StudentIdentityGate;
