import React from 'react';
import { Grade } from '../types';

interface GradeSelectionProps {
  onSelect: (grade: Grade) => void;
  availableGrades: Grade[];
}

const GradeSelection: React.FC<GradeSelectionProps> = ({ onSelect, availableGrades }) => {
  const isAvailable = (grade: Grade) => availableGrades.includes(grade);

  const StatusBadge = ({ isLocked }: { isLocked?: boolean }) => (
    <div className={`flex items-center gap-1.5 ${isLocked ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 'bg-[#00C8FF]/10 text-[#00C8FF] border-[#00C8FF]/20 animate-pulse'} px-2.5 py-1 rounded-full text-[10px] font-black border`}>
      <span className={`w-1.5 h-1.5 rounded-full ${isLocked ? 'bg-rose-500 shadow-[0_0_5px_rgba(239,68,68,0.8)]' : 'bg-[#00C8FF] shadow-[0_0_5px_rgba(0,200,255,0.8)]'}`}></span>
      <span>{isLocked ? 'مغلق حالياً' : 'متاح الآن'}</span>
    </div>
  );

  return (
    <div className="w-full max-w-lg mx-auto animate-fade-in flex flex-col gap-6">
      <h2 className="text-3xl font-black text-center mb-2 text-white drop-shadow-[0_0_15px_rgba(30,109,255,0.4)]">اختر الصف الدراسي</h2>
      
      <div className="grid gap-4">
        <button 
          onClick={() => isAvailable('1') && onSelect('1')}
          disabled={!isAvailable('1')}
          className={`group relative ${isAvailable('1') ? 'glass-card glass-card-hover' : 'bg-white/5 border-white/5 opacity-40 cursor-not-allowed'} border rounded-2xl p-6 transition-all duration-300 flex items-center justify-between overflow-hidden text-right`}
        >
          <div className="flex items-center gap-4 z-10 w-full">
            <span className={`text-4xl ${isAvailable('1') ? 'bg-gradient-to-br from-indigo-500 to-blue-600' : 'bg-slate-800'} rounded-full w-16 h-16 flex items-center justify-center shadow-lg transition-all duration-500`}>1️⃣</span>
            <div className="text-right flex flex-col gap-1 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold text-white">الصف الأول</h3>
                <StatusBadge isLocked={!isAvailable('1')} />
              </div>
              <p className="text-slate-300 text-sm">بنك أسئلة الصف الأول</p>
            </div>
          </div>
          {!isAvailable('1') && <span className="text-rose-450 text-2xl pr-4 drop-shadow-[0_0_8px_rgba(239,68,68,0.4)]">🔒</span>}
        </button>

        <button 
          onClick={() => onSelect('2')}
          className="group relative glass-card glass-card-hover rounded-2xl p-6 transition-all duration-300 flex items-center justify-between overflow-hidden"
        >
          <div className="flex items-center gap-4 z-10 w-full">
            <span className="text-4xl bg-gradient-to-br from-blue-500 to-cyan-500 rounded-full w-16 h-16 flex items-center justify-center shadow-lg transition-all duration-500">2️⃣</span>
            <div className="text-right flex flex-col gap-1 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold text-white">الصف الثاني</h3>
                <StatusBadge />
              </div>
              <p className="text-slate-300 text-sm">بنك أسئلة الصف الثاني</p>
            </div>
          </div>
        </button>

        <button 
          onClick={() => isAvailable('3') && onSelect('3')}
          disabled={!isAvailable('3')}
          className={`group relative ${isAvailable('3') ? 'glass-card glass-card-hover' : 'bg-white/5 border-white/5 opacity-40 cursor-not-allowed'} border rounded-2xl p-6 transition-all duration-300 flex items-center justify-between overflow-hidden text-right`}
        >
          <div className="flex items-center gap-4 z-10 w-full">
            <span className={`text-4xl ${isAvailable('3') ? 'bg-gradient-to-br from-emerald-500 to-teal-600' : 'bg-slate-800'} rounded-full w-16 h-16 flex items-center justify-center shadow-lg transition-all duration-500`}>3️⃣</span>
            <div className="text-right flex flex-col gap-1 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold text-white">الصف الثالث</h3>
                <StatusBadge isLocked={!isAvailable('3')} />
              </div>
              <p className="text-slate-300 text-sm">بنك أسئلة الصف الثالث</p>
            </div>
          </div>
          {!isAvailable('3') && <span className="text-rose-450 text-2xl pr-4 drop-shadow-[0_0_8px_rgba(239,68,68,0.4)]">🔒</span>}
        </button>
      </div>
    </div>
  );
};

export default GradeSelection;
