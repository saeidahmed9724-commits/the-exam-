import React, { useEffect, useState } from 'react';
import { Grade, Question, QuestionType, Subject } from '../types';
import { hasParts, QuestionPartsReadOnly } from './QuestionParts';

interface QuestionsViewerProps {
  questions: Question[];
  onBack: () => void;
  grade?: Grade | null;
  subject?: Subject | null;
}

const QuestionsViewer: React.FC<QuestionsViewerProps> = ({ questions, onBack, grade, subject }) => {
  const hasMcq = questions.some((q) => q.type === 'MCQ');
  const hasTf = questions.some((q) => q.type === 'TF');
  const hasEssay = questions.some((q) => q.type === 'ESSAY');
  const [activeTab, setActiveTab] = useState<QuestionType>(() =>
    hasMcq ? 'MCQ' : hasTf ? 'TF' : 'ESSAY'
  );
  const [showSolutionModal, setShowSolutionModal] = useState<boolean>(false);
  const [showSolutionModal16, setShowSolutionModal16] = useState<boolean>(false);
  const [showSolutionModal18, setShowSolutionModal18] = useState<boolean>(false);
  const [showSolutionModal19, setShowSolutionModal19] = useState<boolean>(false);
  const [showSolutionModal20, setShowSolutionModal20] = useState<boolean>(false);
  const [showSolutionModal21, setShowSolutionModal21] = useState<boolean>(false);
  const [showSolutionModal22, setShowSolutionModal22] = useState<boolean>(false);
  const [showSolutionModal23, setShowSolutionModal23] = useState<boolean>(false);
  const [showSolutionModal24, setShowSolutionModal24] = useState<boolean>(false);
  const [showSolutionModal25, setShowSolutionModal25] = useState<boolean>(false);
  const [showSolutionModal26, setShowSolutionModal26] = useState<boolean>(false);
  const [showSolutionModal27, setShowSolutionModal27] = useState<boolean>(false);
  const [showSolutionModal31, setShowSolutionModal31] = useState<boolean>(false);
  const [showSolutionModal33, setShowSolutionModal33] = useState<boolean>(false);
  const [showSolutionModal34, setShowSolutionModal34] = useState<boolean>(false);
  const [showSolutionModal42, setShowSolutionModal42] = useState<boolean>(false);
  const [showSolutionModal43, setShowSolutionModal43] = useState<boolean>(false);
  const [showSolutionModal44, setShowSolutionModal44] = useState<boolean>(false);
  const [showSolutionModal57, setShowSolutionModal57] = useState<boolean>(false);
  const [showSolutionModal55, setShowSolutionModal55] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [tabDir, setTabDir] = useState<'left' | 'right'>('left');
  const [importantOnlyFilter, setImportantOnlyFilter] = useState<boolean>(false);

  const switchQuestionTab = (next: QuestionType) => {
    const order: QuestionType[] = ['MCQ', 'TF', 'ESSAY'];
    setTabDir(order.indexOf(next) >= order.indexOf(activeTab) ? 'left' : 'right');
    setActiveTab(next);
  };
  const [page, setPage] = useState<number>(1);
  const PAGE_SIZE = 30;
  const importantCount = questions.filter((q) => q.isImportant).length;

  useEffect(() => {
    setPage(1);
  }, [activeTab, searchTerm, importantOnlyFilter]);

  const normalizeArabicText = (text: string): string => {
    if (!text) return '';
    return text
      .replace(/[أإآا]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىي]/g, 'ي')
      .replace(/[\u064B-\u065F]/g, '') // Remove diacritics
      .trim()
      .toLowerCase();
  };

  const filteredQuestions = questions.filter(q => {
    // 1. Filter by tab category
    if (q.type !== activeTab) return false;
    // 1b. Optional Important-only filter
    if (importantOnlyFilter && !q.isImportant) return false;
    
    // 2. Filter by search query if present
    if (!searchTerm.trim()) return true;

    const normalizedQuery = normalizeArabicText(searchTerm);
    const normalizedText = normalizeArabicText(q.text);
    const normalizedContext = q.context ? normalizeArabicText(q.context) : '';
    const normalizedOptions = q.options ? q.options.map(normalizeArabicText).join(' ') : '';
    const normalizedParts = q.parts
      ? q.parts.map((part) => `${part.text} ${part.options.map(normalizeArabicText).join(' ')}`).map(normalizeArabicText).join(' ')
      : '';
    
    return (
      normalizedText.includes(normalizedQuery) ||
      normalizedContext.includes(normalizedQuery) ||
      normalizedOptions.includes(normalizedQuery) ||
      normalizedParts.includes(normalizedQuery)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedQuestions = filteredQuestions.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const isBusinessAnalytics = grade === '2' && (subject === 'BUSINESS_ANALYTICS' || subject === 'FINANCIAL_ACCOUNTING');

  const getOriginalIndex = (qId: string): number => {
    const originalArray = questions.filter(q => q.type === activeTab);
    const originalIdx = originalArray.findIndex(q => q.id === qId);
    return originalIdx !== -1 ? originalIdx + 1 : 1;
  };

  return (
    <div className="w-full max-w-4xl mx-auto animate-pop-spring flex flex-col gap-4 sm:gap-6 h-full pb-10 px-1 sm:px-2 pb-safe text-right">
      {/* Top Toolbar */}
      <div className="red-glass-panel holo-border p-3.5 sm:p-5 rounded-2xl flex items-center justify-between gap-3">
        <button 
          onClick={onBack}
          className="touch-press group flex items-center gap-1.5 sm:gap-2 text-white transition-all bg-[#2A0306] hover:bg-[#D90D0D] border border-[#FF4B4B]/35 px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl cursor-pointer shrink-0"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="group-hover:translate-x-1 transition-transform">
            <line x1="19" y1="12" x2="5" y2="12"></line>
            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
          <span className="font-black text-xs sm:text-sm">رجوع</span>
        </button>

        <div className="text-center flex-1 min-w-0">
          <h2 className="text-base sm:text-2xl font-black text-white truncate">بنك الأسئلة بالإجابات</h2>
          <p className="text-[10px] sm:text-[11px] font-bold text-[#E8D6D6]">عرض {filteredQuestions.length} سؤال</p>
        </div>

        <div className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#2A0306]/80 border border-[#FF4B4B]/30 text-xs font-black text-[#FF4B4B] shrink-0">
          <span>✦</span>
          <span>وضع المراجعة</span>
        </div>
      </div>

      {/* Filter Tabs + Search Row */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 sm:gap-4">
        <div className="flex w-full md:w-auto bg-[#2A0306]/85 p-1.5 rounded-2xl border border-[#FF4B4B]/30 backdrop-blur-md shadow-lg">
          {(hasMcq || (!hasTf && !hasEssay)) && (
            <button
              onClick={() => switchQuestionTab('MCQ')}
              className={`touch-press flex-1 md:flex-none px-2.5 sm:px-6 py-2.5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'MCQ' 
                ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_16px_rgba(255,75,75,0.4)]' 
                : 'text-[#E8D6D6] hover:text-white'
              }`}
            >
              الاختيارات (MCQ)
            </button>
          )}
          {(hasTf || (!hasMcq && !hasEssay)) && (
            <button
              onClick={() => switchQuestionTab('TF')}
              className={`touch-press flex-1 md:flex-none px-2.5 sm:px-6 py-2.5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'TF' 
                ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_16px_rgba(255,75,75,0.4)]' 
                : 'text-[#E8D6D6] hover:text-white'
              }`}
            >
              صح و غلط (T/F)
            </button>
          )}
          {hasEssay && (
            <button
              onClick={() => switchQuestionTab('ESSAY')}
              className={`touch-press flex-1 md:flex-none px-2.5 sm:px-6 py-2.5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'ESSAY' 
                ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_16px_rgba(255,75,75,0.4)]' 
                : 'text-[#E8D6D6] hover:text-white'
              }`}
            >
              {subject === 'ENGLISH' ? 'الترجمة' : 'المقالي'}
            </button>
          )}
          {importantCount > 0 && (
            <button
              type="button"
              onClick={() => setImportantOnlyFilter((v) => !v)}
              aria-pressed={importantOnlyFilter}
              className={`touch-press flex-none px-3 sm:px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap transition-all cursor-pointer border ${
                importantOnlyFilter
                  ? 'bg-[#D90D0D] text-white border-[#FF4B4B] shadow-[0_0_16px_rgba(217,13,13,0.45)]'
                  : 'bg-[#2A0306]/70 text-[#E8D6D6] border-[#FF4B4B]/25 hover:border-[#FF4B4B]/60 hover:text-white'
              }`}
            >
              ✦ المهم فقط ({importantCount})
            </button>
          )}
        </div>

        {/* Search Expand: icon unrolls into input while neighbours shift aside */}
        <div className="flex items-center justify-end shrink-0">
          <div
            className={`relative flex items-center transition-all duration-200 ease-out overflow-hidden ${
              searchOpen || searchTerm.trim()
                ? 'w-full md:w-80'
                : 'w-11'
            }`}
          >
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="فتح البحث"
              className="w-11 h-11 rounded-2xl bg-[#2A0306]/85 border border-[#FF4B4B]/30 flex items-center justify-center text-[#E8D6D6] hover:text-white shrink-0 cursor-pointer z-10"
            >
              <svg className="w-5 h-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
            {(searchOpen || searchTerm.trim()) && (
              <input
                type="text"
                autoFocus={searchOpen}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onBlur={() => {
                  if (!searchTerm.trim()) setSearchOpen(false);
                }}
                placeholder="ابحث بكلمة من السؤال أو الخيارات..."
                className="w-full -mr-11 pr-12 pl-9 py-2.5 bg-[#2A0306]/85 border border-[#FF4B4B]/30 rounded-2xl text-white placeholder-[#E8D6D6]/70 focus:outline-none focus:border-[#FF4B4B] text-right font-medium text-sm"
              />
            )}
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSearchOpen(false);
                }}
                className="absolute left-3 text-[#E8D6D6] hover:text-white transition-colors cursor-pointer text-xs"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      <div
        key={`${activeTab}-${safePage}`}
        className={`flex-1 sm:overflow-y-auto sm:pr-1 space-y-3.5 sm:space-y-4 custom-scrollbar sm:max-h-[66vh] ${
          tabDir === 'left' ? 'animate-tab-left' : 'animate-tab-right'
        }`}
      >
        {filteredQuestions.length === 0 ? (
          <div className="red-glass-panel text-center py-16 text-[#E8D6D6] rounded-2xl p-6">
            {searchTerm.trim() ? (
              <div className="space-y-3">
                <p className="text-lg font-black text-white">لا توجد نتائج تطابق بحثك عن "{searchTerm}"</p>
                <p className="text-sm text-[#E8D6D6]/75">تأكد من كتابة الكلمات بشكل صحيح أو جرب كلمات بحث أخرى</p>
                <button 
                  onClick={() => setSearchTerm('')}
                  className="mt-2 px-5 py-2 rounded-2xl main-cta-btn text-xs font-black cursor-pointer"
                >
                  إعادة تعيين البحث
                </button>
              </div>
            ) : (
              'لا توجد أسئلة مضافة لهذا القسم حالياً.'
            )}
          </div>
        ) : (
          paginatedQuestions.map((q, qIdx) => (
            <div
              key={q.id}
              style={{ animationDelay: `${Math.min(qIdx, 10) * 45}ms` }}
              className="cascade-item red-glass-panel rounded-2xl p-5 sm:p-6 hover:border-[#FF4B4B]/55 transition-all duration-300 group max-w-full"
            >
              <div className="flex gap-3 sm:gap-4 items-start">
                <span className="bg-[#F4F0F0] text-[#8A0A0A] rounded-xl w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-xs sm:text-sm font-black shrink-0 shadow-[0_0_12px_rgba(255,75,75,0.3)]">
                  {getOriginalIndex(q.id)}
                </span>
                <div className="flex-1 space-y-3.5 sm:space-y-4 text-right">
                  {q.context && (
                    <div className="p-3.5 sm:p-4 bg-[#6E0508]/35 border-r-4 border-[#FF4B4B] rounded-2xl text-[#E8D6D6] text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                      <div className="flex items-center gap-2 mb-1 text-white font-black">
                        <span>✦</span>
                        <span>معطيات السؤال:</span>
                      </div>
                      {q.context}
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <h4 className="text-base sm:text-xl font-black text-white leading-relaxed flex-1">{q.text}</h4>
                    {q.isImportant && (
                      <span className="shrink-0 bg-[#D90D0D] text-white text-[10px] font-black px-2.5 py-1 rounded-2xl animate-pulse border border-[#FF4B4B]/60">✦ مهم</span>
                    )}
                  </div>
                  
                  {q.type === 'MCQ' && hasParts(q) && (
                    <QuestionPartsReadOnly question={q} showKey />
                  )}

                  {q.type === 'MCQ' && !hasParts(q) && q.options && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3 text-right">
                      {q.options.map((opt, i) => {
                        const isCorrect = i.toString() === q.correctAnswer;
                        return (
                          <div 
                            key={i} 
                            className={`p-3 sm:p-3.5 rounded-2xl border text-right transition-all flex justify-between items-center text-sm sm:text-base ${
                              isCorrect 
                              ? 'bg-[#F4F0F0] border-white text-[#8A0A0A] shadow-[0_0_18px_rgba(255,75,75,0.35)] font-black' 
                              : 'bg-[#0D0102]/60 border-[#FF4B4B]/20 text-[#E8D6D6]'
                            }`}
                          >
                            <span>
                              <span className="ml-2 opacity-60 text-xs font-black">[{'ABCD'[i]}]</span>
                              {opt}
                            </span>
                            {isCorrect && <span className="mr-2 font-black">✓</span>}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.type === 'TF' && (
                    <div className="flex gap-3">
                      <div className={`px-6 py-2.5 rounded-2xl border font-black flex items-center gap-2 text-sm sm:text-base ${
                        q.correctAnswer === 'true' 
                        ? 'bg-[#F4F0F0] border-white text-[#8A0A0A] shadow-[0_0_16px_rgba(255,75,75,0.35)]' 
                        : 'bg-[#0D0102]/55 border-[#FF4B4B]/15 text-[#E8D6D6] opacity-45 shrink-0'
                      }`}>
                        <span>صح</span>
                        {q.correctAnswer === 'true' && <span>✓</span>}
                      </div>
                      <div className={`px-6 py-2.5 rounded-2xl border font-black flex items-center gap-2 text-sm sm:text-base ${
                        q.correctAnswer === 'false' 
                        ? 'bg-[#F4F0F0] border-white text-[#8A0A0A] shadow-[0_0_16px_rgba(255,75,75,0.35)]' 
                        : 'bg-[#0D0102]/55 border-[#FF4B4B]/15 text-[#E8D6D6] opacity-45 shrink-0'
                      }`}>
                        <span>خطأ</span>
                        {q.correctAnswer === 'false' && <span>✓</span>}
                      </div>
                    </div>
                  )}

                  {q.type === 'ESSAY' && (
                    <div className="space-y-3">
                      <div className="p-4 sm:p-5 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] font-sans">
                        <div className="flex items-center gap-2 mb-1.5 font-black text-sm">
                          <span>✦</span>
                          <span>{subject === 'ENGLISH' ? 'الترجمة النموذجية لتقييم الـ AI:' : 'الإجابة النموذجية المعتمدة:'}</span>
                        </div>
                        <div className="text-sm sm:text-lg leading-relaxed whitespace-pre-wrap font-bold">{q.correctAnswer}</div>
                      </div>
                      {q.modelAnswer && q.modelAnswer !== q.correctAnswer && (
                        <div className="p-4 sm:p-5 rounded-2xl bg-[#2A0306]/70 border border-[#FF4B4B]/25 text-[#E8D6D6] font-sans">
                          <div className="flex items-center gap-2 mb-1.5 text-white font-black text-sm">
                            <span>✦</span>
                            <span>شرح أو إجابة نموذجية إضافية:</span>
                          </div>
                          <div className="text-sm sm:text-base leading-relaxed whitespace-pre-wrap">{q.modelAnswer}</div>
                        </div>
                      )}
                    </div>
                  )}

                  {q.id === 'fa_mcq_16' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal16(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_18' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal18(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_19' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal19(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_20' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal20(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_21' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal21(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_22' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal22(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_23' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal23(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_24' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal24(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_25' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal25(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_26' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal26(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_27' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal27(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_31' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal31(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_32' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_33' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal33(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_34' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal34(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_42' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal42(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_43' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal43(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_44' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal44(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_55' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal55(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}

                  {q.id === 'fa_mcq_57' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => setShowSolutionModal57(true)}
                        className="touch-press flex items-center gap-2 main-cta-btn shine-sweep text-xs md:text-sm px-5 py-2.5 cursor-pointer"
                      >
                        <span className="text-base">💡</span>
                        <span>شرح الحل بالخطوات (اضغط هنا)</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 pb-1 border-t border-[#FF4B4B]/20">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="touch-press px-4 py-2 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs font-black text-white disabled:opacity-40 cursor-pointer"
            >
              → الصفحة السابقة
            </button>
            <span className="text-xs font-black text-[#E8D6D6]">
              صفحة {safePage} من {totalPages} ({filteredQuestions.length} سؤال)
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="touch-press px-4 py-2 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs font-black text-white disabled:opacity-40 cursor-pointer"
            >
              الصفحة التالية ←
            </button>
          </div>
        )}
      </div>

      {/* Solution Steps Modal for Question 32 */}
      {showSolutionModal && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حل مسألة هامش الأمان</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب ربح الوحدة (هامش المساهمة)
                </h5>
                <p className="leading-relaxed text-slate-300">
                  كل وحدة تُباع بسعر <strong className="text-white font-black text-base">9 جنيه</strong>، وتكلفتها المتغيرة <strong className="text-white font-black text-base">6 جنيه</strong>.
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  9 − 6 = 3 جنيه
                </div>
                <span className="text-slate-400 text-xs text-right block">يعني كل وحدة تساهم بـ 3 جنيه في تغطية التكاليف الثابتة.</span>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نقطة التعادل
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نقطة التعادل هي عدد الوحدات التي تغطي التكاليف الثابتة فقط دون ربح أو خسارة. التكاليف الثابتة تبلغ <strong className="text-white font-black">54,000 جنيه</strong>.
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  54,000 ÷ 3 = 18,000 وحدة
                </div>
                <span className="text-slate-400 text-xs text-right block">يعني لازم الشركة تبيع 18,000 وحدة على الأقل حتى لا تخسر.</span>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب المبيعات الفعلية بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات الفعلية الإجمالية قيمتها <strong className="text-white font-black">180,000 جنيه</strong> وسعر بيع الوحدة <strong className="text-white font-black">9 جنيه</strong>.
                </p>
                <p className="text-xs text-slate-300 mt-2 font-bold select-none text-right block">عدد الوحدات المباعة:</p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  180,000 ÷ 9 = 20,000 وحدة
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">4️⃣</span> نحسب هامش الأمان
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  هامش الأمان يمثل الفرق بين المبيعات الفعلية ومبيعات التعادل:
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-lg font-bold border border-white/10">
                  هامش الأمان = المبيعات الفعلية − مبيعات التعادل
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  20,000 − 18,000 = 2,000 وحدة
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 16 */}
      {showSolutionModal16 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حل التكاليف الثابتة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal16(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 عدد الوحدات المباعة = <span className="text-white font-bold">3,000 وحدة</span></div>
              <div>💰 سعر بيع الوحدة = <span className="text-white font-bold">100 جنيه</span></div>
              <div>📉 التكلفة المتغيرة للوحدة = <span className="text-white font-bold">60 جنيه</span></div>
              <div>💵 صافي الدخل = <span className="text-white font-bold">50,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب إجمالي المبيعات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  إجمالي المبيعات = عدد الوحدات × سعر البيع
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  3,000 × 100 = 300,000 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب إجمالي التكاليف المتغيرة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  إجمالي التكاليف المتغيرة = عدد الوحدات × التكلفة المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  3,000 × 60 = 180,000 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = إجمالي المبيعات − إجمالي التكاليف المتغيرة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  300,000 − 180,000 = 120,000 جنيه
                </div>
                <div className="text-xs text-slate-400 mt-2">
                  💡 أو مباشرة بضرب هامش مساهمة الوحدة:
                  <div className="font-mono bg-black/25 p-1 mt-1 rounded text-center text-slate-300 font-bold border border-white/5">
                    (100 − 60) × 3,000 = 40 × 3,000 = 120,000 جنيه
                  </div>
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">4️⃣</span> نستخدم معادلة صافي الدخل
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  صافي الدخل = هامش المساهمة − التكاليف الثابتة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-base font-bold border border-white/10">
                  50,000 = 120,000 − التكاليف الثابتة
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  إذن، التكاليف الثابتة = 120,000 − 50,000
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  التكاليف الثابتة = 70,000 جنيه
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal16(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 18 */}
      {showSolutionModal18 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب نسبة هامش المساهمة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal18(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 إجمالي المبيعات = <span className="text-white font-bold">500,000 جنيه</span></div>
              <div>📉 التكاليف المتغيرة = <span className="text-white font-bold">310,000 جنيه</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-teal-400 font-bold">40,000 جنيه</span> <span className="text-xs text-slate-400">(ليس لها دور في حساب هذه النسبة)</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = المبيعات − التكاليف المتغيرة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  500,000 − 310,000 = 190,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نسبة هامش المساهمة
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  نسبة هامش المساهمة = (هامش المساهمة ÷ المبيعات) × 100
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-base font-bold border border-white/10">
                  (190,000 ÷ 500,000) × 100
                </div>
                <p className="text-xs text-slate-300 mb-2 font-mono text-center">
                  0.38 × 100
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 38%
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal18(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 19 */}
      {showSolutionModal19 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب نقطة التعادل بالوحدات</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal19(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">300,000 جنيه</span></div>
              <div>📈 هامش المساهمة للوحدة = <span className="text-white font-bold">72 جنيه</span></div>
              <div className="text-xs text-slate-400">(المبيعات بلغت مليون جنيه ولكن لا نحتاجها لحساب نقطة التعادل بالوحدات)</div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نطبق قانون نقطة التعادل بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300 font-bold">
                  نقطة التعادل (بالوحدات) = التكاليف الثابتة ÷ هامش المساهمة للوحدة
                </p>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> التعويض والحساب
                </h5>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  300,000 ÷ 72 = 4,166.67 وحدة
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  عند تقريب الكسر لأقرب وحدة صحيحة:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 4,167 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal19(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 20 */}
      {showSolutionModal20 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب صافي الدخل</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal20(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 المبيعات = <span className="text-white font-bold">1,000,000 جنيه</span></div>
              <div>📈 نسبة هامش المساهمة = <span className="text-white font-bold">36%</span></div>
              <div>📉 التكاليف الثابتة = <span className="text-white font-bold">300,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = المبيعات × نسبة هامش المساهمة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  1,000,000 × 36% = 360,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب صافي الدخل
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  صافي الدخل = هامش المساهمة − التكاليف الثابتة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  360,000 − 300,000
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 60,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal20(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 21 */}
      {showSolutionModal21 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب التكاليف المتغيرة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal21(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 المبيعات = <span className="text-white font-bold">1,000,000 جنيه</span></div>
              <div>📈 نسبة هامش المساهمة = <span className="text-white font-bold">36%</span></div>
              <div className="text-xs text-red-400 font-bold">⚠️ ملحوظة: التكاليف الثابتة (300 ألف جنيه) ليس لها أي استخدام في هذا السؤال.</div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = المبيعات × نسبة هامش المساهمة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-black border border-white/5">
                  1,000,000 × 36% = 360,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب التكاليف المتغيرة
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  التكاليف المتغيرة = المبيعات − هامش المساهمة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  1,000,000 − 360,000
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 640,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal21(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 22 */}
      {showSolutionModal22 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب صافي الدخل</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal22(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>📦 عدد الوحدات المباعة = <span className="text-white font-bold">3,000 وحدة</span></div>
              <div>💵 سعر بيع الوحدة = <span className="text-white font-bold">500 جنيه</span></div>
              <div>📉 التكلفة المتغيرة للوحدة = <span className="text-white font-bold">350 جنيه</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">200,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة الإجمالي
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة = (سعر بيع الوحدة − التكلفة المتغيرة للوحدة) × عدد الوحدات المباعة
                </p>
                <div className="bg-black/40 px-3 py-2 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-lg font-bold border border-white/5">
                  (500 − 350) × 3,000
                </div>
                <div className="bg-black/40 px-3 py-2 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-black border border-white/5">
                  150 × 3,000 = 450,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب صافي الدخل
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  صافي الدخل = هامش المساهمة − التكاليف الثابتة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  450,000 − 200,000
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 250,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal22(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 23 */}
      {showSolutionModal23 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب قيمة مبيعات التعادل</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal23(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>💵 سعر بيع الوحدة = <span className="text-white font-bold">500 جنيه</span></div>
              <div>📉 التكلفة المتغيرة للوحدة = <span className="text-white font-bold">350 جنيه</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">200,000 جنيه</span></div>
              <div className="text-xs text-red-400 font-bold">⚠️ ملحوظة: عدد الوحدات المباعة (3,000 وحدة) ليس له أي استخدام في هذا السؤال لأن المطلوب قيمة مبيعات التعادل وليس الربح أو المبيعات الفعلية.</div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة للوحدة = سعر البيع − التكلفة المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  500 − 350 = 150 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نسبة هامش المساهمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نسبة هامش المساهمة = هامش المساهمة للوحدة ÷ سعر البيع
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  150 ÷ 500 = 0.30 (أي 30%)
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب قيمة مبيعات التعادل
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  قيمة مبيعات التعادل = التكاليف الثابتة ÷ نسبة هامش المساهمة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  200,000 ÷ 0.30 = 666,666.67 جنيه
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  عند تقريب المبلغ لأقرب جنيه صحيح:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 666,667 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal23(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 24 */}
      {showSolutionModal24 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب نقطة التعادل بالوحدات</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal24(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>💵 سعر بيع الوحدة = <span className="text-white font-bold">500 جنيه</span></div>
              <div>📉 التكلفة المتغيرة للوحدة = <span className="text-white font-bold">350 جنيه</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">200,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة للوحدة = سعر البيع − التكلفة المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  500 − 350 = 150 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نقطة التعادل بالوحدات
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  نقطة التعادل (وحدات) = التكاليف الثابتة ÷ هامش المساهمة للوحدة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  200,000 ÷ 150 = 1,333.33 وحدة
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  عند تقريب الكسر لأقرب وحدة صحيحة:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 1,333 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal24(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 25 */}
      {showSolutionModal25 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب قيمة المبيعات المستهدفة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal25(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">300,000 جنيه</span></div>
              <div>📈 نسبة هامش المساهمة = <span className="text-white font-bold">36%</span></div>
              <div>🎯 صافي الدخل المستهدف = <span className="text-white font-bold">200,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-5 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نجمع التكاليف الثابتة والدخل المستهدف
                </h5>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  300,000 + 200,000 = 500,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب المبيعات المطلوبة بالقيمة
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  المبيعات المطلوبة = إجمالي البسط ÷ نسبة هامش المساهمة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  500,000 ÷ 36% = 1,388,888.89 جنيه
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  عند تقريب المبلغ لأقرب جنيه صحيح:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 1,388,889 جنيه ✅
                </div>
              </div>
            </div>

            {/* Note / ملحوظة */}
            <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl mt-5 text-slate-300 text-xs leading-relaxed">
              <strong className="text-amber-400 block mb-1">💡 ملحوظة هامة:</strong>
              في مسائل "الدخل المستهدف" تذكر دائمًا القانون: 
              <br />
              <span className="font-bold underline">المبيعات المطلوبة = (التكاليف الثابتة + الربح المستهدف) ÷ نسبة هامش المساهمة</span>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal25(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 26 */}
      {showSolutionModal26 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب نسبة هامش الأمان</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal26(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 قيمة المبيعات الفعليّة = <span className="text-white font-bold">2,000,000 جنيه</span></div>
              <div>💵 سعر بيع الوحدة = <span className="text-white font-bold">20 جنيه</span></div>
              <div>📉 حجم التعادل = <span className="text-white font-bold">80,000 وحدة</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب المبيعات الفعلية بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات بالوحدات = قيمة المبيعات ÷ سعر بيع الوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  2,000,000 ÷ 20 = 100,000 وحدة
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب هامش الأمان بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش الأمان بالوحدات = المبيعات الفعلية بالوحدات − حجم مبيعات التعادل
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  100,000 − 80,000 = 20,000 وحدة
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب نسبة هامش الأمان
                </h5>
                <p className="text-xs text-slate-300 mb-2 font-mono">
                  نسبة هامش الأمان = (هامش الأمان بالوحدات ÷ المبيعات الفعلية بالوحدات) × 100
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  (20,000 ÷ 100,000) × 100 = 20%
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 20% ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal26(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 27 */}
      {showSolutionModal27 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب هامش الأمان بالقيمة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal27(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>👤 إجمالي المبيعات = <span className="text-white font-bold">1,000,000 جنيه (5,000 وحدة)</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">300,000 جنيه</span></div>
              <div>💵 هامش المساهمة للوحدة = <span className="text-white font-bold">80 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب نقطة التعادل بالوحدات
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نقطة التعادل = التكاليف الثابتة ÷ هامش المساهمة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  300,000 ÷ 80 = 3,750 وحدة
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب سعر بيع الوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات = 5,000 وحدة بقيمة 1,000,000 جنيه
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  1,000,000 ÷ 5,000 = 200 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب مبيعات التعادل بالقيمة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  مبيعات التعادل بالقيمة = نقطة التعادل (بالوحدات) × سعر بيع الوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  3,750 × 200 = 750,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">4️⃣</span> نحسب هامش الأمان بالقيمة
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  هامش الأمان بالقيمة = المبيعات الفعلية − مبيعات التعادل
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  1,000,000 − 750,000
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 250,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal27(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 31 */}
      {showSolutionModal31 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب حجم التعادل بالوحدات</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal31(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">60,000 جنيه</span></div>
              <div>💵 سعر البيع للوحدة = <span className="text-white font-bold">20 جنيه</span></div>
              <div>📈 نسبة هامش المساهمة = <span className="text-white font-bold">40%</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  هامش المساهمة للوحدة = سعر البيع × نسبة هامش المساهمة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  20 × 40% = 20 × 0.40 = 8 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب نقطة التعادل بالوحدات
                </h5>
                <p className="text-xs text-slate-300 mb-2 font-mono">
                  نقطة التعادل بالوحدات = التكاليف الثابتة ÷ هامش المساهمة للوحدة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  60,000 ÷ 8
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 7,500 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal31(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 33 */}
      {showSolutionModal33 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب الأثر على هامش المساهمة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات الرياضية والمنطقية للوصول للحل الصحيح</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal33(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات والافتراضات:</h5>
              <div>📉 نسبة التكاليف المتغيرة = <span className="text-white font-bold">60% من المبيعات</span></div>
              <div>⚡ تم زيادة أسعار البيع بنسبة = <span className="text-white font-bold">10%</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">لم تتغير</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نسبة هامش المساهمة قبل الزيادة
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نسبة هامش المساهمة = 100% − نسبة التكاليف المتغيرة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  100% − 60% = 40%
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> افتراض مبيعات للتوضيح
                </h5>
                <p className="leading-relaxed text-slate-300">
                  نفترض أن قيمة المبيعات الأصلية كانت 100 جنيه:<br />
                  • التكاليف المتغيرة تبلغ = 60 جنيه<br />
                  • هامش المساهمة الأصلي = 40 جنيه
                </p>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> بعد زيادة السعر بنسبة %10
                </h5>
                <p className="leading-relaxed text-slate-300">
                  المبيعات الجديدة = 110 جنيه (زيادة 10%)<br />
                  التكاليف المتغيرة تظل ثابتة = 60 جنيه<br />
                  • هامش المساهمة الجديد = 110 − 60 = 50 جنيه
                </p>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">4️⃣</span> حساب نسبة التغيّر (الزيادة)
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  الزيادة في الهامش = 50 − 40 = 10 جنيه<br />
                  نسبة الزيادة = (الزيادة ÷ الهامش الأصلي) × 100
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  (10 ÷ 40) × 100 = 25%
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = زيادة بنسبة 25% ✅
                </div>
              </div>
            </div>

            {/* Note / ملحوظة */}
            <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl mt-5 text-slate-300 text-xs leading-relaxed">
              <strong className="text-amber-400 block mb-1">💡 ملحوظة هامّة:</strong>
              عند زيادة سعر البيع بنسبة 10% مع بقاء التكاليف ثابتة، يرتفع هامش المساهمة بمعدل أسرع بكثير (بنسبة 25%) نظرًا للرافعة التشغيلية وتركيز الأثر الإيجابي مباشرة في الهامش.
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal33(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 34 */}
      {showSolutionModal34 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب عدد الوحدات المطلوبة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات للوصول للهدف المخطط من حجم المبيعات</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal34(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>💵 سعر بيع الوحدة = <span className="text-white font-bold">130 جنيه</span></div>
              <div>📦 المواد المباشرة = <span className="text-white font-bold">22 جنيه</span></div>
              <div>👥 العمالة المباشرة = <span className="text-white font-bold">15 جنيه</span></div>
              <div>⚡ تكاليف متغيرة صناعية = <span className="text-white font-bold">10 جنيه</span></div>
              <div>🔗 تكاليف مباشرة أخرى = <span className="text-white font-bold">3 جنيه</span></div>
              <div>🏢 التكاليف الثابتة = <span className="text-white font-bold">1,600,000 جنيه</span></div>
              <div>🎯 الربح المطلوب = <span className="text-white font-bold">250,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب إجمالي التكاليف المتغيرة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  إجمالي التكاليف المتغيرة للوحدة = المواد المباشرة + العمالة المباشرة + التكاليف المتغيرة الصناعية + التكاليف المباشرة الأخرى
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  22 + 15 + 10 + 3 = 50 جنيه
                </div>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب هامش المساهمة للوحدة
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  هامش المساهمة للوحدة = سعر بيع الوحدة − التكلفة المتغيرة للوحدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  130 − 50 = 80 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> نحسب عدد الوحدات المطلوبة لتحقيق الربح المستهدف
                </h5>
                <p className="text-xs text-slate-300 mb-2 font-mono">
                  عدد الوحدات المطلوبة = (التكاليف الثابتة + الربح المطلوب) ÷ هامش المساهمة للوحدة
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  (1,600,000 + 250,000) ÷ 80 = 23,125 وحدة
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 23,125 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal34(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 43 */}
      {showSolutionModal43 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">الحد الأقصى لسعر الشراء الخارجي</h3>
                  <p className="text-[11px] text-slate-400">تحليل التكلفة القابلة للتجنب لتحديد سعر الشراء العادل</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal43(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-[#FF4B4B] mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>📦 حجم الاحتياج = <span className="text-white font-bold">60,000 قرص مدمج</span></div>
              <div>💵 التكاليف المتغيرة التي يمكن تجنبها = <span className="text-white font-bold">29,000 جنيه</span></div>
              <div>🏢 توفير بالتكاليف الثابتة غير المباشرة = <span className="text-white font-bold">4,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> تحديد إجمالي التكاليف الموفرة (القابلة للتجنب)
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  إجمالي التكاليف التي يتم تجنبها في حال الشراء الخارجي = التكاليف المتغيرة + التوفير في التكاليف الثابتة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  29,000 + 4,000 = 33,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> تحديد الحد الأقصى لسعر الشراء الإجمالي
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  يجب ألا يتعدى سعر الشراء من الخارج إجمالي التكاليف التي يتم توفيرها بالشركة حتى لا تزيد التكاليف الإجمالية.
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  🎯 الحد الأقصى = 33,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal43(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 44 */}
      {showSolutionModal44 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">الحد الأقصى مع فرصة بديلة</h3>
                  <p className="text-[11px] text-slate-400">إدخال تكلفة الفرصة البديلة في تحليل الصنع أو الشراء</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal44(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-[#FF4B4B] mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>🏢 توفير التكاليف الثابتة = <span className="text-white font-bold">0 جنيه (لا يمكن خفضها)</span></div>
              <div>🌱 هامش ربح المنتج البديل الجديد = <span className="text-white font-bold">4,000 جنيه</span></div>
              <div>💵 تكاليف تصنيع متغيرة يتم تجنبها = <span className="text-white font-bold">28,000 جنيه</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> فهم فكرة البديل (منفعة الفرصة البديلة)
                </h5>
                <p className="leading-relaxed text-slate-300 text-xs">
                  عند شراء المنتج من الخارج، ستتاح للشركة إمكانية استغلال الطاقة الإنتاجية الشاغرة لإنتاج منتج آخر يدر عليها هامش ربح إضافي تبلغ قيمته <span className="text-[#FF4B4B] font-bold">4,000 جنيه</span>. هذا يعتبر ميزة ومنفعة إضافية من الشراء الخارجي.
                </p>
              </div>

              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> تجميع إجمالي المنافع والتكاليف الملائمة القابلة للتجنب
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  الحد الأقصى لسعر الشراء = التكاليف القابلة للتجنب + منفعة الفرصة البديلة (المنتج البديل)
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  28,000 + 4,000 = 32,000 جنيه
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">3️⃣</span> اتخاذ القرار النهائي
                </h5>
                <p className="text-xs text-slate-300 mb-2">
                  الحد الأقصى المقبول لسعر الشراء من الخارج هو:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  🎯 32,000 جنيه ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal44(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 57 */}
      {showSolutionModal57 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب عدد الوحدات المصنعة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات لمعرفة كمية المنتجات التي تم تصنيعها</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal57(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>📦 مخزون أول يناير = <span className="text-white font-bold">46,000 وحدة مواد خام</span></div>
              <div>🛒 المشتريات خلال يناير = <span className="text-white font-bold">185,000 وحدة مواد خام</span></div>
              <div>📦 مخزون آخر يناير = <span className="text-white font-bold">51,000 وحدة مواد خام</span></div>
              <div>📐 احتياج المنتج النهائي = <span className="text-white font-bold">4 وحدات مواد خام للوحدة</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> نحسب المواد المستخدمة في الإنتاج
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  المواد المستخدمة = مخزون أول المدة + المشتريات − مخزون آخر المدة
                </p>
                <div className="bg-black/40 px-3 py-2.5 rounded-lg font-mono text-center my-2 text-[#FF4B4B] text-xl font-bold border border-white/5">
                  46,000 + 185,000 − 51,000 = 180,000 وحدة مواد خام
                </div>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-emerald-400 mb-2 text-base flex items-center gap-1.5">
                  <span className="text-lg">2️⃣</span> نحسب عدد الوحدات المنتجة (التي تم تصنيعها)
                </h5>
                <p className="text-xs text-slate-300 mb-2 font-mono">
                  عدد الوحدات المنتجة = المواد المستخدمة ÷ احتياج المنتج الواحد
                </p>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-emerald-400 text-xl font-bold border border-white/10">
                  180,000 ÷ 4
                </div>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 45,000 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal57(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Steps Modal for Question 55 */}
      {showSolutionModal55 && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[150] p-0 sm:p-4 animate-fade-in text-right" dir="rtl">
          <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90dvh] overflow-y-auto custom-scrollbar pb-safe sm:pb-8 animate-sheet-up sm:animate-card-3d-in">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="text-3xl">💡</span>
                <div className="text-right">
                  <h3 className="text-lg md:text-xl font-extrabold text-[#FF4B4B]">خطوات حساب حجم المبيعات المتوقعة</h3>
                  <p className="text-[11px] text-slate-400">تابع الخطوات لحساب المبيعات المتوقعة لشهر يناير</p>
                </div>
              </div>
              <button 
                onClick={() => setShowSolutionModal55(false)}
                className="text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inputs / المعطيات */}
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 mb-5 text-slate-300 space-y-1">
              <h5 className="font-extrabold text-amber-400 mb-2 border-b border-white/5 pb-1">📋 المعطيات:</h5>
              <div>📦 مخزون أول يناير = <span className="text-white font-bold">3,000 وحدة</span></div>
              <div>⚙️ إنتاج يناير = <span className="text-white font-bold">9,400 وحدة</span></div>
              <div>📦 مخزون آخر يناير = <span className="text-white font-bold">2,500 وحدة</span></div>
              <div>🎯 المطلوب = <span className="text-emerald-400 font-bold">حجم مبيعات يناير</span></div>
            </div>

            {/* Steps list */}
            <div className="space-y-4 text-slate-200 text-sm">
              <div className="bg-white/5 p-4 rounded-xl border border-white/5 select-none hover:border-white/10 transition-colors">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">⚖️</span> القانون المستخدم
                </h5>
                <p className="leading-relaxed text-slate-300 font-mono text-xs">
                  المبيعات = مخزون أول المدة + الإنتاج − مخزون آخر المدة
                </p>
              </div>

              <div className="bg-[#102a45]/60 p-4 rounded-xl border border-[#00C8FF]/30 select-none">
                <h5 className="font-extrabold text-[#FF4B4B] mb-1.5 text-base flex items-center gap-1.5">
                  <span className="text-lg">1️⃣</span> تطبيق المعادلة الحسابية
                </h5>
                <div className="bg-black/50 px-3 py-2.5 rounded-lg font-mono text-center my-3 text-[#FF4B4B] text-xl font-bold border border-white/10">
                  3,000 + 9,400 − 2,500
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  بجمع مخزون أول المدة مع الإنتاج نحصل على المتاح للبيع وهو 12,400 وحدة، ثم نطرح مخزون آخر يناير المتوقع وهو 2,500 وحدة:
                </p>
                <div className="bg-emerald-500/20 text-emerald-200 py-3 rounded-lg text-center font-bold text-2xl border border-emerald-500/30">
                  = 9,900 وحدة ✅
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-8 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setShowSolutionModal55(false)}
                className="bg-gradient-to-r from-blue-600 to-[#1E6DFF] hover:from-blue-500 hover:to-[#00C8FF] text-white px-8 py-3 rounded-xl font-bold cursor-pointer transition-all duration-300 shadow-lg shadow-blue-600/20 w-full sm:w-auto text-center"
              >
                فهمت الطريقة، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default QuestionsViewer;
