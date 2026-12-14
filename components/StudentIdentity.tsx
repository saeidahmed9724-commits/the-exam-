import React, { useState } from 'react';

export interface StudentIdentity {
  name: string;
  committee: string;
}

interface StudentIdentityGateProps {
  onSave: (identity: StudentIdentity) => void;
  initial?: StudentIdentity | null;
  onClose?: () => void;
}

/**
 * Asked once per device: the student writes his name and his committee number
 * (رقم اللجنة). The answer is saved locally so he never types it again, and it
 * is attached to every exam result that goes to Supabase.
 */
const StudentIdentityGate: React.FC<StudentIdentityGateProps> = ({ onSave, initial, onClose }) => {
  const [name, setName] = useState(initial?.name ?? '');
  const [committee, setCommittee] = useState(initial?.committee ?? '');
  const [error, setError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanCommittee = committee.trim();
    if (!cleanName || !cleanCommittee) {
      setError('اكتب الاسم ورقم اللجنة الأول');
      return;
    }
    onSave({ name: cleanName, committee: cleanCommittee });
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md animate-fade-in"></div>

      <form
        onSubmit={submit}
        className="bg-[#081A3A]/95 border border-white/10 backdrop-blur-xl rounded-3xl shadow-2xl w-full max-w-md relative overflow-hidden animate-enter-card"
      >
        <div className="bg-[#071B3D]/90 border-b border-white/10 p-6 text-white text-center">
          <div className="text-4xl mb-2">🎓</div>
          <h2 className="text-2xl font-black">قبل ما تبدأ</h2>
          <p className="text-[#00C8FF] text-sm font-bold opacity-90 mt-1">
            اكتب اسمك ورقم اللجنة — هيتحفظوا مرة واحدة بس
          </p>
        </div>

        <div className="p-6 space-y-4 text-right">
          <div>
            <label className="block text-sm font-bold text-[#C7D4F5] mb-2">الاسم</label>
            <input
              value={name}
              onChange={e => { setName(e.target.value); setError(''); }}
              placeholder="اسمك الكامل"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-[#00C8FF]/60"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-[#C7D4F5] mb-2">رقم اللجنة</label>
            <input
              value={committee}
              onChange={e => { setCommittee(e.target.value); setError(''); }}
              placeholder="رقم اللجنة"
              inputMode="numeric"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-[#00C8FF]/60"
            />
          </div>

          {error && <p className="text-[#FF4A70] text-sm font-bold">{error}</p>}

          <button
            type="submit"
            className="w-full neon-glow-btn-primary rounded-xl py-3 font-black text-lg"
          >
            يلا نبدأ
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-full text-slate-400 hover:text-white text-sm font-bold py-1"
            >
              إلغاء
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

export default StudentIdentityGate;
