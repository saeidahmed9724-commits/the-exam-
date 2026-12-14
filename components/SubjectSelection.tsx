import React from 'react';
import { Subject } from '../types';

interface SubjectSelectionProps {
  onSelect: (subject: Subject) => void;
  onBack: () => void;
}

const SubjectSelection: React.FC<SubjectSelectionProps> = ({ onSelect, onBack }) => {
  return (
    <div className="w-full max-w-lg mx-auto animate-fade-in flex flex-col gap-6">
      <div className="flex items-center justify-between mb-2">
         <button 
           onClick={onBack}
           className="p-2 hover:bg-white/10 rounded-full text-white/70 transition-colors"
         >
           <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
             <path d="M19 12H5M12 19l-7-7 7-7"/>
           </svg>
         </button>
         <h2 className="text-3xl font-black text-center text-white drop-shadow-[0_0_15px_rgba(30,109,255,0.4)] flex-1">اختر المادة</h2>
      </div>
      
      <div className="grid gap-4">
        <button 
          onClick={() => onSelect('PRODUCTION_OPERATIONS')}
          className="group relative glass-card glass-card-hover rounded-2xl p-6 transition-all duration-300 flex items-center justify-between overflow-hidden cursor-pointer"
        >
          <div className="flex items-center gap-4 z-10 w-full">
            <span className="text-4xl bg-gradient-to-br from-blue-500 to-cyan-600 rounded-full w-16 h-16 flex items-center justify-center shadow-lg transition-all duration-500">⚙️</span>
            <div className="text-right flex flex-col gap-1 flex-1">
               <h3 className="text-xl font-bold text-white">إدارة الإنتاج والعمليات</h3>
               <p className="text-slate-300 text-sm">بنك أسئلة إدارة الإنتاج والعمليات</p>
            </div>
          </div>
        </button>

        <button 
          onClick={() => onSelect('ENGLISH')}
          className="group relative glass-card glass-card-hover rounded-2xl p-6 transition-all duration-300 flex items-center justify-between overflow-hidden cursor-pointer"
        >
          <div className="flex items-center gap-4 z-10 w-full">
            <span className="text-4xl bg-gradient-to-br from-emerald-400 to-teal-600 rounded-full w-16 h-16 flex items-center justify-center shadow-lg transition-all duration-500">🇬🇧</span>
            <div className="text-right flex flex-col gap-1 flex-1">
               <h3 className="text-xl font-bold text-white">اللغة الانجليزية</h3>
               <p className="text-slate-300 text-sm">بنك أسئلة اللغة الانجليزية</p>
            </div>
          </div>
        </button>

        <button 
          onClick={() => onSelect('FINANCIAL_ACCOUNTING')}
          className="group relative glass-card glass-card-hover rounded-2xl p-6 transition-all duration-300 flex items-center justify-between overflow-hidden cursor-pointer"
        >
          <div className="flex items-center gap-4 z-10 w-full">
            <span className="text-4xl bg-gradient-to-br from-rose-500 to-red-600 rounded-full w-16 h-16 flex items-center justify-center shadow-lg transition-all duration-500">📕</span>
            <div className="text-right flex flex-col gap-1 flex-1">
               <h3 className="text-xl font-bold text-white">مبادئ المحاسبة الإدارية</h3>
               <p className="text-slate-300 text-sm">بنك أسئلة المحاسبة الإدارية</p>
            </div>
          </div>
        </button>

        <button 
          onClick={() => onSelect('BUSINESS_ANALYTICS')}
          className="group relative glass-card glass-card-hover rounded-2xl p-6 transition-all duration-300 flex items-center justify-between overflow-hidden cursor-pointer"
        >
          <div className="flex items-center gap-4 z-10 w-full">
            <span className="text-4xl bg-gradient-to-br from-amber-400 to-orange-600 rounded-full w-16 h-16 flex items-center justify-center shadow-lg transition-all duration-500">📊</span>
            <div className="text-right flex flex-col gap-1 flex-1">
               <h3 className="text-xl font-bold text-white">تحليلات الأعمال</h3>
               <p className="text-slate-300 text-sm">بنك أسئلة تحليلات الأعمال</p>
            </div>
          </div>
        </button>

        <button 
          onClick={() => onSelect('MIS')}
          className="group relative glass-card glass-card-hover rounded-2xl p-6 transition-all duration-300 flex items-center justify-between overflow-hidden cursor-pointer"
        >
          <div className="flex items-center gap-4 z-10 w-full">
            <span className="text-4xl bg-gradient-to-br from-cyan-400 to-blue-600 rounded-full w-16 h-16 flex items-center justify-center shadow-lg transition-all duration-500">🖥️</span>
            <div className="text-right flex flex-col gap-1 flex-1">
               <h3 className="text-xl font-bold text-white">نظم المعلومات الإدارية</h3>
               <p className="text-slate-300 text-sm">بنك أسئلة نظم المعلومات</p>
            </div>
          </div>
        </button>

        <button 
          onClick={() => onSelect('FINANCIAL_MANAGEMENT')}
          className="group relative glass-card glass-card-hover rounded-2xl p-6 transition-all duration-300 flex items-center justify-between overflow-hidden cursor-pointer"
        >
          <div className="flex items-center gap-4 z-10 w-full">
            <span className="text-4xl bg-gradient-to-br from-blue-400 to-indigo-600 rounded-full w-16 h-16 flex items-center justify-center shadow-lg transition-all duration-500">💰</span>
            <div className="text-right flex flex-col gap-1 flex-1">
               <h3 className="text-xl font-bold text-white">مبادئ الإدارة المالية</h3>
               <p className="text-slate-300 text-sm">بنك أسئلة الإدارة المالية</p>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};

export default SubjectSelection;
