import React, { useEffect, useMemo, useState } from 'react';
import { ExamAttemptRecord, Question } from '../types';
import { getMistakes, removeMistake, earnedBadges, improvement, pointsForAttempt,
  syncMistakes, getMistakeSyncCode, createMistakeSyncCode, connectMistakeSyncCode } from '../services/learningService';

interface Props {
  profileKey: string;
  attempts: ExamAttemptRecord[];
  onBack: () => void;
  onPractice: (questions: Question[], grade: string, subject: string) => void;
}
export default function LearningDashboard({ profileKey, attempts, onBack, onPractice }: Props) {
  const [rows, setRows] = useState(() => getMistakes(profileKey));
  const [tab, setTab] = useState<'all'|'top'>('all');
  const [code, setCode] = useState(() => getMistakeSyncCode(profileKey));
  const [importCode, setImportCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [syncState, setSyncState] = useState<'local'|'syncing'|'synced'|'error'>('local');
  const [syncError, setSyncError] = useState('');
  const runSync = async () => {
    if (!getMistakeSyncCode(profileKey)) return;
    setSyncState('syncing'); setSyncError('');
    try { await syncMistakes(profileKey); setRows(getMistakes(profileKey)); setSyncState('synced'); }
    catch(e) { setSyncError(e instanceof Error ? e.message : 'تعذّرت المزامنة'); setSyncState('error'); }
  };
  useEffect(() => {
    setRows(getMistakes(profileKey));
    setCode(getMistakeSyncCode(profileKey));
    const refresh = (event: Event) => {
      if ((event as CustomEvent<string>).detail === profileKey) setRows(getMistakes(profileKey));
    };
    window.addEventListener('exam-mistakes-updated', refresh);
    void runSync();
    const onFocus = () => { if (document.visibilityState === 'visible') void runSync(); };
    document.addEventListener('visibilitychange',onFocus);
    return () => { window.removeEventListener('exam-mistakes-updated', refresh); document.removeEventListener('visibilitychange',onFocus); };
  }, [profileKey]);
  const generate = () => {
    try { const next = createMistakeSyncCode(profileKey); setCode(next); setShowCode(true); void runSync(); }
    catch { setSyncError('تعذّر إنشاء رمز المزامنة على الجهاز'); setSyncState('error'); }
  };
  const link = () => {
    try {
      connectMistakeSyncCode(profileKey, importCode); setCode(getMistakeSyncCode(profileKey));
      setImportCode(''); setShowCode(false); void runSync();
    } catch(e) { setSyncError(e instanceof Error ? e.message : 'الرمز غير صحيح'); setSyncState('error'); }
  };
  const copyCode = async () => {
    if (!code) return;
    try { await navigator.clipboard.writeText(code); } catch { setShowCode(true); }
  };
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
    <div className="rounded-2xl bg-[#2A0306]/80 border border-[#FF4B4B]/30 p-4 space-y-3">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <div><h2 className="font-black text-lg">☁️ مزامنة أخطائي بين الأجهزة</h2>
          <p className="text-xs text-[#E8D6D6]/80">البيانات مشفّرة. رمز المزامنة هو مفتاح الربط، احتفظ بيه في مكان آمن.</p>
        </div>
        <span className="text-xs font-bold">{syncState==='syncing'?'جاري المزامنة...':syncState==='synced'?'✓ تمّت المزامنة':syncState==='error'?'⚠️ مشكلة في المزامنة':code?'متصل — في انتظار المزامنة':'على الجهاز فقط'}</span>
      </div>
      {!code ? <div className="flex flex-wrap gap-2">
        <button className="main-cta-btn px-4 py-2 rounded-xl text-sm font-black" onClick={generate}>إنشاء رمز مزامنة</button>
        <input className="bg-[#0D0102] border border-white/20 rounded-xl px-3 py-2 flex-1 min-w-[170px] text-xs" dir="ltr" placeholder="رمز الجهاز الأول" value={importCode} onChange={e=>setImportCode(e.target.value)} />
        <button className="border border-white/25 px-4 py-2 rounded-xl text-sm font-bold" disabled={!importCode.trim()} onClick={link}>ربط الجهاز</button>
      </div> : <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <button onClick={()=>setShowCode(v=>!v)} className="border border-white/25 px-3 py-2 rounded-xl text-xs">{showCode?'إخفاء الرمز':'إظهار رمز الربط'}</button>
          <button onClick={()=>void copyCode()} className="border border-white/25 px-3 py-2 rounded-xl text-xs">نسخ الرمز</button>
          <button onClick={()=>void runSync()} disabled={syncState==='syncing'} className="main-cta-btn px-3 py-2 rounded-xl text-xs font-bold disabled:opacity-50">مزامنة الآن</button>
        </div>
        {showCode && <code dir="ltr" className="block break-all select-all bg-[#0D0102] border border-white/20 rounded-xl p-3 text-xs">{code}</code>}
        <p className="text-xs text-[#E8D6D6]/75">على الجهاز الثاني، اكتب نفس اسم الطالب ورقم اللجنة ثم افتح أخطائي، وحط رمز الربط.</p>
      </div>}
      {syncError && <p role="alert" className="text-red-300 text-sm">{syncError}</p>}
      {!code && <p className="text-xs text-[#E8D6D6]/70">بدون الربط، أخطاؤك هتفضل محفوظة محليًا عادي. ما تبعتش رمز المزامنة لأي حد.</p>}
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
    {!visible.length && <p className="rounded-2xl bg-[#2A0306] p-6 text-center">لسه مفيش أخطاء محفوظة. حل امتحان أو اربط جهازك القديم عشان تظهر أخطاؤك.</p>}
    <div className="space-y-3">{visible.map((entry,idx)=><article key={entry.id} className="rounded-2xl bg-[#2A0306]/70 border border-[#FF4B4B]/30 p-4 space-y-2">
      <div className="flex justify-between gap-3"><span className="font-bold text-[#FF9999]">#{idx+1} · غلطت {entry.wrongCount} مرة</span><button className="text-xs underline" onClick={()=>{removeMistake(profileKey,entry.id);setRows(getMistakes(profileKey));}}>إزالة من المراجعة</button></div>
      <p className="font-black">{entry.question.text}</p>
      {entry.question.type==='MCQ' && entry.question.options && <p className="text-sm text-[#E8D6D6]">{entry.question.options.map((o,i)=><span key={i} className="block">{i+1}. {o}</span>)}</p>}
      <p className="text-sm text-emerald-300 font-bold">الإجابة الصحيحة: {entry.question.type==='MCQ' ? entry.question.options?.[Number(entry.question.correctAnswer)] ?? 'غير متاحة' : entry.question.type==='TF' ? entry.question.correctAnswer==='true'?'صح':'غلط' : entry.question.modelAnswer || entry.question.correctAnswer}</p>
      <p className="text-xs opacity-70">{entry.lastAnswer ? `إجابتك السابقة: ${entry.question.type==='MCQ' ? entry.question.options?.[Number(entry.lastAnswer)] ?? entry.lastAnswer : entry.lastAnswer}` : 'لم يتم إدخال إجابة'}</p>
    </article>)}</div>
    <p className="text-xs opacity-70">الأخطاء بتتحفظ محليًا وتتم مزامنتها بعد ربط الأجهزة برمز واحد وتوفر الإنترنت وإعداد Supabase. النقاط والشارات محسوبة من سجل محاولات بروفايلك.</p>
  </section>;
}
