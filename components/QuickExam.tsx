import React, { useEffect, useRef, useState } from 'react';
import { ExamResult, Question } from '../types';
interface Props { questions: Question[]; onFinish: (result: ExamResult) => void; onExit: () => void; }
export default function QuickExam({questions,onFinish,onExit}:Props) {
  const [answers,setAnswers]=useState<Record<string,string>>({});
  const [index,setIndex]=useState(0);
  const [seconds,setSeconds]=useState(180);
  const started=useRef(Date.now());
  const answersRef=useRef(answers);
  const finished=useRef(false);
  answersRef.current=answers;
  const submit=() => {
    if(finished.current)return;
    finished.current=true;
    let correct=0;
    const wrongQuestions:{question:Question;userAnswer:string}[]=[];
    questions.forEach(q=>{
      const ans=answersRef.current[q.id]||'';
      if(ans!=='' && ans===q.correctAnswer) correct++;
      else wrongQuestions.push({question:q,userAnswer:ans});
    });
    onFinish({totalScore:correct,maxScore:questions.length,mcqScore:questions.filter(q=>q.type==='MCQ'&&answersRef.current[q.id]===q.correctAnswer).length,tfScore:questions.filter(q=>q.type==='TF'&&answersRef.current[q.id]===q.correctAnswer).length,essayScore:0,isPassed:correct>=Math.ceil(questions.length/2),durationSeconds:Math.min(180,Math.max(1,Math.ceil((Date.now()-started.current)/1000))),details:{correctCount:correct,wrongCount:wrongQuestions.length,wrongQuestions}});
  };
  useEffect(()=>{
    const timer=window.setInterval(()=>{
      const remaining=Math.max(0,180-Math.floor((Date.now()-started.current)/1000));
      setSeconds(remaining);
      if(remaining===0) submit();
    },250);
    return ()=>window.clearInterval(timer);
  },[]);
  const q=questions[index];
  if(!q)return <div className="text-white p-6">الأسئلة غير متاحة حاليًا. <button onClick={onExit}>رجوع</button></div>;
  const optionList=q.type==='TF'?[['true','صح'],['false','غلط']]:q.options?.map((opt,i)=>[String(i),opt])||[];
  return <main dir="rtl" className="w-full max-w-2xl mx-auto px-3 py-5 text-white space-y-5">
    <div className="flex items-center justify-between gap-3">
      <div><h1 className="font-black text-xl">⚡ امتحان سريع</h1><p className="text-sm opacity-75">10 أسئلة · 3 دقائق</p></div>
      <span className={`text-2xl font-black tabular-nums ${seconds<30?'text-red-400':'text-white'}`}>{String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</span>
    </div>
    <div className="h-2 rounded-full bg-[#2A0306] overflow-hidden"><div className="h-full bg-[#D90D0D] transition-all" style={{width:`${seconds/180*100}%`}}/></div>
    <section className="rounded-2xl bg-[#2A0306]/75 border border-[#FF4B4B]/30 p-5 space-y-5">
      <p className="text-xs text-[#FF9999] font-bold">سؤال {index+1} من {questions.length}</p>
      <h2 className="text-lg font-black leading-relaxed">{q.text}</h2>
      <div className="grid gap-2">{optionList.map(([value,label])=><button type="button" key={value} onClick={()=>setAnswers(a=>({...a,[q.id]:value}))} className={`text-right rounded-xl p-3 border font-bold ${answers[q.id]===value?'bg-[#D90D0D] border-[#FF7777]':'bg-[#0D0102] border-white/20'}`}>{label}</button>)}</div>
    </section>
    <div className="flex justify-between gap-2">
      <button onClick={onExit} className="rounded-xl px-4 py-3 border border-white/30">إنهاء بدون حفظ</button>
      {index>0 && <button onClick={()=>setIndex(i=>i-1)} className="rounded-xl px-4 py-3 border border-white/30">السابق</button>}
      {index<questions.length-1?<button onClick={()=>setIndex(i=>i+1)} className="main-cta-btn rounded-xl px-6 py-3 font-black">التالي ←</button>:<button onClick={submit} className="main-cta-btn rounded-xl px-6 py-3 font-black">تسليم الامتحان ✓</button>}
    </div>
  </main>;
}
