import React, { useState } from 'react';
import { Question, QuestionType, ExamConfig } from '../types';

interface AdminPanelProps {
  questions: Question[];
  config: ExamConfig;
  onUpdateQuestions: (qs: Question[]) => void;
  onUpdateConfig: (cfg: ExamConfig) => void;
  onClose: () => void;
}

const AdminPanel: React.FC<AdminPanelProps> = ({ 
  questions, config, onUpdateQuestions, onUpdateConfig, onClose 
}) => {
  const [activeTab, setActiveTab] = useState<'add' | 'list' | 'config'>('add');
  
  // Edit Mode State
  const [editingId, setEditingId] = useState<string | null>(null);

  // New Question State
  const [newQText, setNewQText] = useState('');
  const [newQType, setNewQType] = useState<QuestionType>('MCQ');
  const [newQOptions, setNewQOptions] = useState<string[]>(['', '', '', '']);
  const [newQCorrect, setNewQCorrect] = useState('');
  const [newQModelAnswer, setNewQModelAnswer] = useState('');

  // Media State
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'video' | 'audio'>('none');
  const [mediaUrl, setMediaUrl] = useState('');

  const resetForm = () => {
    setNewQText('');
    setNewQType('MCQ');
    setNewQOptions(['', '', '', '']);
    setNewQCorrect('');
    setNewQModelAnswer('');
    setMediaType('none');
    setMediaUrl('');
    setEditingId(null);
  };

  const handleSaveQuestion = () => {
    if (!newQText) return alert("اكتب نص السؤال");

    const questionData: Question = {
      id: editingId ? editingId : Date.now().toString(), // Use existing ID if editing, else new ID
      text: newQText,
      type: newQType,
      correctAnswer: newQCorrect,
      options: newQType === 'MCQ' ? newQOptions : undefined,
      modelAnswer: newQType === 'ESSAY' ? newQModelAnswer : undefined,
      media: mediaType !== 'none' && mediaUrl ? { type: mediaType, url: mediaUrl } : undefined
    };

    if (editingId) {
      // Update existing question
      const updatedQuestions = questions.map(q => q.id === editingId ? questionData : q);
      onUpdateQuestions(updatedQuestions);
      alert("تم تعديل السؤال بنجاح ✅");
    } else {
      // Add new question
      onUpdateQuestions([...questions, questionData]);
      alert("تمت إضافة السؤال بنجاح ✅");
    }
    
    resetForm();
  };

  const handleEditClick = (q: Question) => {
    setEditingId(q.id);
    setNewQText(q.text);
    setNewQType(q.type);
    setNewQCorrect(q.correctAnswer);
    setNewQModelAnswer(q.modelAnswer || '');
    setNewQOptions(q.options ? [...q.options] : ['', '', '', '']);
    
    if (q.media) {
      setMediaType(q.media.type);
      setMediaUrl(q.media.url);
    } else {
      setMediaType('none');
      setMediaUrl('');
    }

    setActiveTab('add'); // Switch to form view
  };

  const handleCancelEdit = () => {
    resetForm();
  };

  const handleDeleteQuestion = (id: string) => {
    if(confirm("هل أنت متأكد من الحذف؟")) {
      onUpdateQuestions(questions.filter(q => q.id !== id));
      if (editingId === id) resetForm();
    }
  };

  return (
    <div className="w-full bg-[#081A3A]/95 border border-white/10 backdrop-blur-xl text-white rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[85vh] text-right dir-rtl select-none">
      <div className="flex justify-between items-center mb-6 border-b border-white/10 pb-4">
        <h2 className="text-2xl font-black text-white flex items-center gap-2">
          <span>🛠️</span>
          <span>لوحة تحكم الإدارة (Admin)</span>
        </h2>
        <button onClick={onClose} className="bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/20 text-rose-300 px-4 py-1.5 rounded-xl font-bold cursor-pointer transition-colors">خروج</button>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        <button 
          onClick={() => { setActiveTab('add'); if(!editingId) resetForm(); }} 
          className={`px-5 py-2.5 rounded-xl font-bold cursor-pointer transition-all ${activeTab === 'add' ? 'bg-[#1E6DFF] text-white shadow-lg shadow-[#1E6DFF]/30' : 'bg-white/5 border border-white/10 text-slate-300'}`}
        >
          {editingId ? '✏️ تعديل السؤال الحالي' : '➕ إضافة سؤال جديد'}
        </button>
        <button 
          onClick={() => setActiveTab('list')} 
          className={`px-5 py-2.5 rounded-xl font-bold cursor-pointer transition-all ${activeTab === 'list' ? 'bg-[#1E6DFF] text-white shadow-lg shadow-[#1E6DFF]/30' : 'bg-white/5 border border-white/10 text-slate-300'}`}
        >
          🗂️ بنك الأسئلة ({questions.length})
        </button>
        <button 
          onClick={() => setActiveTab('config')} 
          className={`px-5 py-2.5 rounded-xl font-bold cursor-pointer transition-all ${activeTab === 'config' ? 'bg-[#1E6DFF] text-white shadow-lg shadow-[#1E6DFF]/30' : 'bg-white/5 border border-white/10 text-slate-300'}`}
        >
          ⚙️ إعدادات الامتحان
        </button>
      </div>

      {activeTab === 'add' && (
        <div className="space-y-4 relative text-right">
          {editingId && (
            <div className="bg-amber-950/20 border-r-4 border-amber-500 p-3 mb-4 flex justify-between items-center rounded-xl border border-amber-500/10">
              <span className="text-amber-400 font-bold">⚠️ أنت الآن في وضع التعديل</span>
              <button onClick={handleCancelEdit} className="text-xs bg-amber-500/25 hover:bg-amber-500/40 px-2.5 py-1 rounded-lg text-amber-300 font-bold transition-all">إلغاء التعديل</button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold mb-1 text-slate-300">نوع السؤال</label>
              <select 
                value={newQType} 
                onChange={(e) => setNewQType(e.target.value as QuestionType)}
                className="w-full p-2.5 bg-slate-900 border border-white/10 text-white rounded-xl focus:outline-none focus:border-[#00C8FF]"
              >
                <option value="MCQ" className="bg-[#081A3A]">اختيار من متعدد (MCQ)</option>
                <option value="TF" className="bg-[#081A3A]">صح و خطأ (True/False)</option>
                <option value="ESSAY" className="bg-[#081A3A]">مقال (Essay)</option>
              </select>
            </div>
            
            {/* Media Type Selector */}
            <div>
              <label className="block font-bold mb-1 text-slate-300">إرفاق ميديا (اختياري)</label>
              <select 
                value={mediaType} 
                onChange={(e) => setMediaType(e.target.value as any)}
                className="w-full p-2.5 bg-slate-900 border border-white/10 text-white rounded-xl focus:outline-none focus:border-[#00C8FF]"
              >
                <option value="none" className="bg-[#081A3A]">بدون ميديا</option>
                <option value="image" className="bg-[#081A3A]">صورة (Image)</option>
                <option value="video" className="bg-[#081A3A]">فيديو (Video)</option>
                <option value="audio" className="bg-[#081A3A]">صوت (Audio)</option>
              </select>
            </div>
          </div>

          {/* Media URL Input */}
          {mediaType !== 'none' && (
             <div className="bg-slate-950/40 p-3 rounded-xl border border-white/10">
               <label className="block font-bold mb-1 text-sm text-slate-300">رابط الميديا (URL)</label>
               <input 
                 type="text" 
                 value={mediaUrl} 
                 onChange={e => setMediaUrl(e.target.value)}
                 className="w-full p-2.5 bg-slate-900 border border-white/10 rounded-xl text-left text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00C8FF]"
                 dir="ltr"
                 placeholder={`https://example.com/${mediaType}.ext`}
               />
               <p className="text-[11px] text-[#00C8FF] mt-1.5">
                 * يفضل استخدام روابط مباشرة (Direct Links).
               </p>
               {mediaUrl && mediaType === 'image' && (
                 <div className="mt-2">
                   <p className="text-xs mb-1 text-slate-400">معاينة:</p>
                   <img src={mediaUrl} alt="Preview" className="h-20 object-contain rounded border border-white/10 bg-black/20" />
                 </div>
               )}
             </div>
          )}

          <div>
            <label className="block font-bold mb-1 text-slate-300">نص السؤال</label>
            <textarea 
              value={newQText} 
              onChange={e => setNewQText(e.target.value)}
              className="w-full p-3 bg-slate-900 border border-white/10 rounded-xl h-24 text-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00C8FF]"
              placeholder="أدخل نص السؤال هنا..."
            />
          </div>

          {newQType === 'MCQ' && (
            <div className="space-y-2">
              <label className="block font-bold text-slate-300">الاختيارات (اضغط على الدائرة لتحديد الإجابة الصحيحة)</label>
              {newQOptions.map((opt, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <span className="w-6 text-center font-bold text-[#00C8FF]">{idx + 1}</span>
                  <input 
                    type="text" 
                    value={opt} 
                    onChange={e => {
                      const newOpts = [...newQOptions];
                      newOpts[idx] = e.target.value;
                      setNewQOptions(newOpts);
                    }}
                    className={`flex-1 p-2.5 bg-slate-900 border rounded-xl text-white focus:outline-none focus:border-[#00C8FF] ${newQCorrect === idx.toString() ? 'border-emerald-500 bg-emerald-950/10' : 'border-white/10'}`}
                    placeholder={`الاختيار ${idx + 1}`}
                  />
                  <input 
                    type="radio" 
                    name="correctMcq" 
                    checked={newQCorrect === idx.toString()}
                    onChange={() => setNewQCorrect(idx.toString())}
                    className="w-5 h-5 accent-emerald-500 cursor-pointer"
                  />
                </div>
              ))}
            </div>
          )}

          {newQType === 'TF' && (
            <div>
              <label className="block font-bold mb-2 text-slate-300">الإجابة الصحيحة</label>
              <div className="flex gap-4">
                <label className={`flex-1 flex items-center justify-center gap-2 cursor-pointer p-3.5 rounded-xl border transition-colors ${newQCorrect === 'true' ? 'bg-emerald-950/20 border-emerald-500 text-emerald-300' : 'bg-slate-900 border-white/10'}`}>
                  <input type="radio" name="tf" value="true" checked={newQCorrect === 'true'} onChange={() => setNewQCorrect('true')} className="w-5 h-5 accent-emerald-500 cursor-pointer" />
                  <span className="font-bold">صح (True)</span>
                </label>
                <label className={`flex-1 flex items-center justify-center gap-2 cursor-pointer p-3.5 rounded-xl border transition-colors ${newQCorrect === 'false' ? 'bg-rose-955/20 border-rose-500 text-rose-300' : 'bg-slate-900 border-white/10'}`}>
                  <input type="radio" name="tf" value="false" checked={newQCorrect === 'false'} onChange={() => setNewQCorrect('false')} className="w-5 h-5 accent-rose-500 cursor-pointer" />
                  <span className="font-bold">خطأ (False)</span>
                </label>
              </div>
            </div>
          )}

          {newQType === 'ESSAY' && (
            <div>
              <label className="block font-bold mb-1 text-slate-300">الإجابة النموذجية (للمصحح الذكي)</label>
              <textarea 
                value={newQModelAnswer} 
                onChange={e => setNewQModelAnswer(e.target.value)}
                className="w-full p-3 bg-slate-900 border border-white/10 rounded-xl h-24 text-white focus:outline-none focus:border-[#00C8FF]"
                placeholder="أدخل الإجابة النموذجية..."
              />
              <input type="hidden" value={newQCorrect} />
            </div>
          )}

          <div className="flex gap-3 mt-6">
            <button 
              onClick={handleSaveQuestion}
              className={`flex-1 font-black py-4 rounded-xl text-white shadow-lg transition-all cursor-pointer ${editingId ? 'bg-amber-600 hover:bg-amber-500' : 'bg-emerald-600 hover:bg-emerald-500'}`}
            >
              {editingId ? 'حفظ التعديلات' : 'حفظ السؤال في البنك'}
            </button>
            
            {editingId && (
              <button 
                onClick={handleCancelEdit}
                className="px-6 py-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer transition-all"
              >
                إلغاء
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'list' && (
        <div className="space-y-3">
          {questions.length === 0 && <p className="text-slate-400 text-center py-8">لا توجد أسئلة حالياً.</p>}
          {questions.map((q, idx) => (
            <div key={q.id} className="border border-white/10 bg-white/5 p-4 rounded-2xl flex md:flex-row flex-col justify-between items-start gap-4 hover:bg-white/10 transition-all">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <span className={`inline-block px-2.5 py-1 text-xs rounded-lg font-bold ${
                    q.type === 'MCQ' ? 'bg-blue-950/40 text-blue-300 border border-blue-500/20' : 
                    q.type === 'TF' ? 'bg-orange-950/40 text-orange-300 border border-orange-500/20' : 'bg-purple-950/40 text-purple-300 border border-purple-500/20'
                  }`}>
                    {q.type}
                  </span>
                  {q.media && <span className="inline-block px-2.5 py-1 text-xs bg-[#00C8FF]/10 text-[#00C8FF] rounded-lg border border-[#00C8FF]/20">📎 {q.media.type}</span>}
                </div>
                <h4 className="font-extrabold text-lg text-white leading-relaxed">{q.text}</h4>
                
                {q.type === 'MCQ' && (
                  <ul className="list-disc list-inside text-sm text-slate-350 mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                    {q.options?.map((o, i) => (
                      <li key={i} className={i.toString() === q.correctAnswer ? "text-emerald-300 font-extrabold bg-emerald-950/20 px-2.5 py-1 rounded-xl border border-emerald-500/20" : ""}>
                        <span className="font-mono text-xs opacity-60">[{'ABCD'[i]}]</span> {o}
                      </li>
                    ))}
                  </ul>
                )}
                
                {q.type === 'TF' && (
                  <div className="mt-3 text-sm flex items-center gap-2">
                    <span className="text-slate-450">الإجابة الصحيحة:</span>
                    <span className={q.correctAnswer === 'true' ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                      {q.correctAnswer === 'true' ? 'صح ✅' : 'خطأ ❌'}
                    </span>
                  </div>
                )}
              </div>
              
              <div className="flex flex-row md:flex-col gap-2 shrink-0 md:self-start self-end">
                <button 
                  onClick={() => handleEditClick(q)} 
                  className="bg-[#1E6DFF]/10 border border-[#1E6DFF]/30 hover:bg-[#1E6DFF]/25 hover:text-white text-indigo-250 px-4 py-2 rounded-xl text-sm font-black flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <span>✏️</span> تعديل
                </button>
                <button 
                  onClick={() => handleDeleteQuestion(q.id)} 
                  className="bg-rose-600/10 border border-rose-500/30 hover:bg-rose-650/25 hover:text-white text-rose-300 px-4 py-2 rounded-xl text-sm font-black flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                   <span>🗑️</span> حذف
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'config' && (
        <div className="space-y-4">
           <div>
              <label className="block font-bold mb-1 text-slate-300">عدد أسئلة الاختيار من متعدد للعرض</label>
              <input type="number" value={config.mcqCount} onChange={e => onUpdateConfig({...config, mcqCount: +e.target.value})} className="w-full p-2.5 bg-slate-900 border border-white/10 text-white rounded-xl focus:outline-none focus:border-[#00C8FF]" />
           </div>
           <div>
              <label className="block font-bold mb-1 text-slate-300">عدد أسئلة الصح والخطأ للعرض</label>
              <input type="number" value={config.tfCount} onChange={e => onUpdateConfig({...config, tfCount: +e.target.value})} className="w-full p-2.5 bg-slate-900 border border-white/10 text-white rounded-xl focus:outline-none focus:border-[#00C8FF]" />
           </div>
           <div>
              <label className="block font-bold mb-1 text-slate-300">عدد الأسئلة المقالية للعرض</label>
              <input type="number" value={config.essayCount} onChange={e => onUpdateConfig({...config, essayCount: +e.target.value})} className="w-full p-2.5 bg-slate-900 border border-white/10 text-white rounded-xl focus:outline-none focus:border-[#00C8FF]" />
           </div>
           <div>
              <label className="block font-bold mb-1 text-slate-300">نسبة النجاح (من 100)</label>
              <input type="number" value={config.passingScore} onChange={e => onUpdateConfig({...config, passingScore: +e.target.value})} className="w-full p-2.5 bg-slate-900 border border-white/10 text-white rounded-xl focus:outline-none focus:border-[#00C8FF]" />
           </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
