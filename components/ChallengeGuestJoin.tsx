import React, { useState } from 'react';
import ThemeLogo from './ThemeLogo';
import { StudentIdentity, makeGuestIdentity } from '../services/registrationService';
import { normalizeDigits, validateCommittee, validateName } from '../services/studentValidation';

interface ChallengeGuestJoinProps {
  code: string;
  onJoin: (identity: StudentIdentity) => void;
  onFullSignup: () => void;
}

/**
 * The screen behind an invite link. A friend taps the link, types a name, and
 * is inside the room — no committee number, no grade pick, no registration.
 * The committee field is optional and only there for the friends list.
 */
const ChallengeGuestJoin: React.FC<ChallengeGuestJoinProps> = ({ code, onJoin, onFullSignup }) => {
  const [name, setName] = useState('');
  const [committee, setCommittee] = useState('');
  const [nameError, setNameError] = useState('');
  const [committeeError, setCommitteeError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const nameProblem = validateName(name);
    const committeeProblem = committee.trim() ? validateCommittee(committee) : null;
    setNameError(nameProblem ?? '');
    setCommitteeError(committeeProblem ?? '');
    if (nameProblem || committeeProblem) return;
    onJoin(makeGuestIdentity(name, committee.trim() ? normalizeDigits(committee.trim()) : ''));
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-[#0D0102]/92 backdrop-blur-lg animate-fade-in" />

      <form
        onSubmit={submit}
        noValidate
        className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md relative overflow-hidden animate-sheet-up sm:animate-card-3d-in pb-safe sm:pb-0 text-right"
      >
        <div className="bg-gradient-to-b from-[#2A0306] to-[#0D0102]/90 border-b border-[#FF4B4B]/25 p-5 sm:p-6 text-white text-center">
          <ThemeLogo
            variant="icon"
            alt="EXAM COMMUNITY"
            className="w-14 h-14 mx-auto mb-2 rounded-2xl border border-[#FF4B4B]/50 shadow-[0_0_24px_rgba(217,13,13,0.5)] object-contain"
          />
          <p className="text-xs font-bold text-[#E8D6D6]">دعوة تحدي</p>
          <h2 className="text-2xl font-black text-white mt-0.5">ادخل التحدي باسمك</h2>
          <p className="text-[#E8D6D6]/85 text-xs font-bold mt-1">
            غرفة <span className="font-mono font-black text-white">{code}</span> — مش محتاج تسجيل، اكتب اسمك وادخل.
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-3.5">
          <div>
            <label className="block text-sm font-black text-white mb-2">اسمك</label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError('');
              }}
              autoFocus
              className="w-full p-3 bg-[#0D0102] border border-[#FF4B4B]/30 text-white rounded-xl focus:outline-none focus:border-[#FF4B4B] placeholder:text-[#E8D6D6]/60 text-sm font-bold"
              placeholder="اكتب اسمك زي ما تحب يظهر في الغرفة"
            />
            {nameError && <p className="text-[#FF4B4B] text-xs font-bold mt-1.5">{nameError}</p>}
          </div>

          <div>
            <label className="block text-sm font-black text-white mb-2">
              رقم اللجنة <span className="text-[#E8D6D6]/60 font-bold">(اختياري)</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={committee}
              onChange={(e) => {
                setCommittee(e.target.value);
                setCommitteeError('');
              }}
              className="w-full p-3 bg-[#0D0102] border border-[#FF4B4B]/30 text-white rounded-xl focus:outline-none focus:border-[#FF4B4B] placeholder:text-[#E8D6D6]/60 text-sm font-bold"
              placeholder="من 1 لـ 26"
            />
            {committeeError ? (
              <p className="text-[#FF4B4B] text-xs font-bold mt-1.5">{committeeError}</p>
            ) : (
              <p className="text-[#E8D6D6]/70 text-[11px] font-bold mt-1.5">
                محتاجه بس لو عايز تضيف أصحاب في لستتك — تقدر تسيبه فاضي وتلعب عادي.
              </p>
            )}
          </div>

          <button
            type="submit"
            className="touch-press main-cta-btn shine-sweep w-full py-3.5 text-sm sm:text-base font-black cursor-pointer"
          >
            ادخل الغرفة الآن ←
          </button>

          <button
            type="button"
            onClick={onFullSignup}
            className="w-full py-2 text-[11px] font-bold text-[#E8D6D6]/70 hover:text-white cursor-pointer"
          >
            أو سجّل بياناتك كاملة من الأول
          </button>
        </div>
      </form>
    </div>
  );
};

export default ChallengeGuestJoin;
