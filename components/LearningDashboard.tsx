import React, { useMemo, useState } from 'react';
import { ExamAttemptRecord, Question } from '../types';
import { getMistakes, removeMistake, earnedBadges, improvement, pointsForAttempt } from '../services/learningService';

interface Props {
  profileKey: string;
  attempts: ExamAttemptRecord[];
  onBack: () => void;
  onPractice: (questions: Question[], grade: string, subject: string) => void;
}
export default function LearningDashboard({ profileKey, attempts, onBack, onPractice }: Props) {
  const [rows, setRows] = useState(() => getMistakes(profileKey));
  const [tab, setTab] = useState<'all'|'top'>('all');
  const sorted = useMemo(() => [...rows].sort((a,b) => b.wrongCount - a.wrongCount || b.lastWrongAt.localeCompare(a.lastWrongAt)), [rows]);
  const visible = tab === 'top' ? sorted.slice(0,10) : rows;
  const pts = attempts.reduce((total,a) => total + pointsForAttempt(a), 0);
  const delta = improvement(attempts);
  const startPractice = () => {
    const first=visible[0];
    if(!first)return;
    const questions=visible.filter(r=>r.grade===first.grade && r.subject===first.subject).map(r=>r.question);
    if (questions.length) onPractice(questions,first.grade,first.subject);
  };
  return <section dir="rtl" className="w-full max-w-4xl mx-auto p-3 sm:p-6 space-y-5 text-white">
    <div className="flex flex-wrap justify-between items-center gap-2">
      <h1 className="text-2xl font-black">📚 أخطائي ومراجعتي</h1>
      <button className="rounded-xl border border-white/30 px-4 py-2" onClick={onBack}>العودة للرئيسية</button>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      <div className="rounded-2xl bg-[#2A0306] p-4 border border-[#FF4B4B]/30"><p>مجموع نقاطك</p><strong className="text-2xl">{pts} XP</strong></div>
      <div className="rounded-2xl bg-[#2A0306] p-4 border border-[#FF4B4B]/30"><p>أسئلة للمراجعة</p><strong className="text-2xl">{rows.length}</strong></div>
      <div className="rounded-2xl bg-[#2A0306] p-4 border border-[#FF4B4B]/30"><p>التحسّن من أول امتحان</p><strong className="text-2xl">{delta === null ? 'بعد امتحانين' : (delta > 0 ? '+' : '') + delta + ' نقطة مئوية'}</strong></div>
    </div>
    <div className="flex flex-wrap gap-2">{earnedBadges(attempts).map(b=><span key={b} className="rounded-full bg-[#401319] px-3 py-2 font-bold">{b}</span>)}</div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-2">
        <button onClick={()=>setTab('all')} className={`rounded-xl px-4 py-2 ${tab==='all'?'bg-[#D90D0D]':'bg-[#2A0306]'}`}>كل أخطائي</button>
        <button onClick={()=>setTab('top')} className={`rounded-xl px-4 py-2 ${tab==='top'?'bg-[#D90D0D]':'bg-[#2A0306]'}`}>الأكثر غلطًا (10)</button>
      </div>
      <button disabled={!visible.length} onClick={startPractice} className="main-cta-btn rounded-xl px-5 py-2 font-black disabled:opacity-40">راجع أسئلة المادة ←</button>
    </div>
    {!visible.length && <p className="rounded-2xl bg-[#2A0306] p-6 text-center">لسه مفيش أخطاء محفوظة على الجهاز ده. حل امتحان علشان تبدأ المراجعة.</p>}
    <div className="space-y-3">{visible.map((entry,idx)=><article key={entry.id} className="rounded-2xl bg-[#2A0306]/70 border border-[#FF4B4B]/30 p-4 space-y-2">
      <div className="flex justify-between gap-3"><span className="font-bold text-[#FF9999]">#{idx+1} · غلطت {entry.wrongCount} مرة</span><button className="text-xs underline" onClick={()=>{removeMistake(profileKey,entry.id);setRows(getMistakes(profileKey));}}>إزالة من المراجعة</button></div>
      <p className="font-black">{entry.question.text}</p>
      {entry.question.type==='MCQ' && entry.question.options && <p className="text-sm text-[#E8D6D6]">{entry.question.options.map((o,i)=><span key={i} className="block">{i+1}. {o}</span>)}</p>}
      <p className="text-sm text-emerald-300 font-bold">الإجابة الصحيحة: {entry.question.type==='MCQ' ? entry.question.options?.[Number(entry.question.correctAnswer)] ?? 'غير متاحة' : entry.question.type==='TF' ? entry.question.correctAnswer==='true'?'صح':'غلط' : entry.question.modelAnswer || entry.question.correctAnswer}</p>
      <p className="text-xs opacity-70">{entry.lastAnswer ? `إجابتك السابقة: ${entry.question.type==='MCQ' ? entry.question.options?.[Number(entry.lastAnswer)] ?? entry.lastAnswer : entry.lastAnswer}` : 'لم يتم إدخال إجابة'}</p>
    </article>)}</div>
    <p className="text-xs opacity-70">الأخطاء بتتحفظ محليًا على الجهاز الحالي. النقاط والشارات محسوبة من سجل محاولات بروفايلك.</p>
  </section>;
}
