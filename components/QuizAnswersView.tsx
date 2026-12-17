import React, { useEffect, useMemo, useState } from 'react';
import { Grade, Grade3Branch, QuizItem } from '../types';
import { GRADE3_BRANCHES } from '../services/siteSettings';
import { matchesArabicQuery, normalizeArabicSearch } from '../services/quizAnswersService';
import { StudentBranchChoice } from '../services/registrationService';

interface QuizAnswersViewProps {
  quizzes: QuizItem[];
  onBack: () => void;
  initialGrade?: Grade | null;
  initialBranch?: Grade3Branch | null;
  initialSubjectTitle?: string | null;
  studentBranch?: StudentBranchChoice | null;
  onSelectStudentBranch?: (branch: StudentBranchChoice) => void;
}

const GRADE_BADGE: Record<Grade, string> = {
  '1': 'الصف الأول',
  '2': 'الصف الثاني 25/26',
  '3': 'الصف الثالث',
};

const BranchSvgIcon: React.FC<{ kind: 'BANKS' | 'PROJECTS' | 'OTHER' }> = ({ kind }) => {
  const props = {
    xmlns: 'http://www.w3.org/2000/svg',
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  if (kind === 'BANKS') {
    return (
      <svg {...props}>
        <line x1="3" x2="21" y1="22" y2="22" />
        <line x1="6" x2="6" y1="18" y2="11" />
        <line x1="10" x2="10" y1="18" y2="11" />
        <line x1="14" x2="14" y1="18" y2="11" />
        <line x1="18" x2="18" y1="18" y2="11" />
        <polygon points="12 2 20 7 4 7" />
      </svg>
    );
  }
  if (kind === 'PROJECTS') {
    return (
      <svg {...props}>
        <path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
        <path d="M17 18h1" />
        <path d="M12 18h1" />
        <path d="M7 18h1" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
    </svg>
  );
};

const QuizAnswersView: React.FC<QuizAnswersViewProps> = ({
  quizzes,
  onBack,
  initialGrade = null,
  initialBranch = null,
  initialSubjectTitle = null,
  studentBranch = null,
  onSelectStudentBranch,
}) => {
  const effectiveInitialBranch: StudentBranchChoice | null =
    studentBranch ?? (initialGrade === '3' && initialBranch ? initialBranch : null);

  const [showBranchPrompt, setShowBranchPrompt] = useState<boolean>(!effectiveInitialBranch);
  const [gradeFilter, setGradeFilter] = useState<Grade | 'ALL'>(() => {
    if (effectiveInitialBranch === 'BANKS' || effectiveInitialBranch === 'PROJECTS') return '3';
    return initialGrade || 'ALL';
  });
  const [branchFilter, setBranchFilter] = useState<Grade3Branch | 'ALL'>(() => {
    if (effectiveInitialBranch === 'BANKS' || effectiveInitialBranch === 'PROJECTS') {
      return effectiveInitialBranch;
    }
    return initialGrade === '3' && initialBranch ? initialBranch : 'ALL';
  });
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubjectTitle || 'ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showAllGradesBar, setShowAllGradesBar] = useState<boolean>(false);

  useEffect(() => {
    if (studentBranch === 'BANKS' || studentBranch === 'PROJECTS') {
      setGradeFilter('3');
      setBranchFilter(studentBranch);
      setShowAllGradesBar(false);
      setShowBranchPrompt(false);
    } else if (studentBranch === 'OTHER') {
      setShowBranchPrompt(false);
    }
  }, [studentBranch]);

  const handleChooseBranch = (choice: StudentBranchChoice) => {
    onSelectStudentBranch?.(choice);
    if (choice === 'BANKS' || choice === 'PROJECTS') {
      setGradeFilter('3');
      setBranchFilter(choice);
      setShowAllGradesBar(false);
    } else {
      setGradeFilter('ALL');
      setBranchFilter('ALL');
      setShowAllGradesBar(true);
    }
    setSubjectFilter('ALL');
    setShowBranchPrompt(false);
  };

  const branchScopedQuizzes = useMemo(() => {
    return quizzes.filter((quiz) => {
      if (gradeFilter !== 'ALL' && quiz.grade !== gradeFilter) return false;
      if (
        gradeFilter === '3' &&
        branchFilter !== 'ALL' &&
        quiz.branch &&
        quiz.branch !== branchFilter
      ) {
        return false;
      }
      return true;
    });
  }, [quizzes, gradeFilter, branchFilter]);

  const subjectTabs = useMemo(() => {
    const counts = new Map<string, number>();
    branchScopedQuizzes.forEach((q) => {
      const key = q.subjectTitle.trim();
      if (!key) return;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([title, count]) => ({ title, count }))
      .sort((a, b) => a.title.localeCompare(b.title, 'ar'));
  }, [branchScopedQuizzes]);

  useEffect(() => {
    if (subjectFilter !== 'ALL' && !subjectTabs.some((s) => s.title === subjectFilter)) {
      setSubjectFilter('ALL');
    }
  }, [subjectTabs, subjectFilter]);

  const normQuery = useMemo(() => normalizeArabicSearch(searchQuery), [searchQuery]);

  const filteredQuizzes = useMemo(() => {
    return branchScopedQuizzes
      .filter((quiz) => {
        if (subjectFilter !== 'ALL' && quiz.subjectTitle.trim() !== subjectFilter) return false;
        if (!normQuery) return true;
        if (matchesArabicQuery(`${quiz.title} ${quiz.subjectTitle}`, searchQuery)) {
          return true;
        }
        return (quiz.items || []).some((entry) =>
          matchesArabicQuery(
            `${entry.question} ${entry.answer} ${entry.explanation || ''} ${(entry.options || []).join(' ')}`,
            searchQuery
          )
        );
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [branchScopedQuizzes, subjectFilter, normQuery, searchQuery]);

  const totalEntriesCount = useMemo(
    () => filteredQuizzes.reduce((acc, q) => acc + (q.items?.length || 0), 0),
    [filteredQuizzes]
  );

  const isQuizExpanded = (quizId: string, index: number): boolean => {
    if (normQuery) return true;
    if (quizId in expandedIds) return Boolean(expandedIds[quizId]);
    return filteredQuizzes.length === 1 || index === 0;
  };

  const toggleExpanded = (quizId: string, index: number) => {
    const current = isQuizExpanded(quizId, index);
    setExpandedIds((prev) => ({
      ...prev,
      [quizId]: !current,
    }));
  };

  const expandOrCollapseAll = () => {
    const allOpen = filteredQuizzes.every((q, idx) => isQuizExpanded(q.id, idx));
    const next: Record<string, boolean> = {};
    filteredQuizzes.forEach((q) => {
      next[q.id] = !allOpen;
    });
    setExpandedIds(next);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1800);
    } catch {
      /* ignore clipboard refusal */
    }
  };

  const activeBranchLabel =
    branchFilter !== 'ALL' && gradeFilter === '3'
      ? `شعبتك: ${GRADE3_BRANCHES[branchFilter].title}`
      : gradeFilter !== 'ALL'
        ? GRADE_BADGE[gradeFilter]
        : 'كل الصفوف والشعب';

  return (
    <div
      className="w-full max-w-3xl mx-auto flex flex-col gap-5 py-2 sm:py-4 px-1 sm:px-2 pb-safe text-right"
      dir="rtl"
    >
      {/* Minimal Editorial Page Header (Unboxed, zero nested glass clutter) */}
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="touch-press h-9 px-3.5 rounded-full bg-[#170406] hover:bg-[#2A0509] border border-white/[0.1] hover:border-white/25 text-xs font-bold text-[#E8D6D6] hover:text-white flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <span>→</span>
            <span>رجوع</span>
          </button>

          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-black text-white tracking-tight truncate">
              إجابات الكويزات
            </h1>
            <p className="text-[11px] sm:text-xs font-bold text-[#E8D6D6]/60">
              {filteredQuizzes.length} كويز متاح · {totalEntriesCount} سؤال بإجابته
            </p>
          </div>
        </div>

        {!showBranchPrompt && (
          <button
            type="button"
            onClick={() => setShowBranchPrompt(true)}
            className="touch-press h-9 px-3.5 rounded-full bg-[#170406] hover:bg-[#240609] border border-white/[0.1] hover:border-[#FF4B4B]/45 text-xs font-bold text-white flex items-center gap-2 cursor-pointer shrink-0 transition-colors"
            title="تغيير الشعبة"
          >
            <span className="w-2 h-2 rounded-full bg-[#FF4B4B]" />
            <span>{activeBranchLabel}</span>
            <span className="text-[#E8D6D6]/55 text-[11px]">تغيير</span>
          </button>
        )}
      </header>

      {/* Ask Student About Their Branch (Focused SelectionCard Step) */}
      {showBranchPrompt && (
        <section className="py-4 sm:py-6 space-y-6 text-center animate-card-3d-in">
          <div className="space-y-1.5 max-w-md mx-auto">
            <span className="inline-block px-3 py-1 rounded-full bg-white/[0.06] border border-white/[0.09] text-[11px] font-bold text-[#E8D6D6]">
              تخصيص الكويزات
            </span>
            <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight">
              أنت في أي شعبة؟
            </h2>
            <p className="text-xs sm:text-sm text-[#E8D6D6]/70 font-medium leading-relaxed">
              اختر شعبتك مرة واحدة علشان نعرضلك موادك وكويزاتك بس بدون تشتيت
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl mx-auto">
            {(['BANKS', 'PROJECTS'] as Grade3Branch[]).map((bKey) => {
              const b = GRADE3_BRANCHES[bKey];
              const isSelected = branchFilter === bKey && gradeFilter === '3';
              return (
                <button
                  key={bKey}
                  type="button"
                  onClick={() => handleChooseBranch(bKey)}
                  className={`group touch-press p-4 sm:p-5 rounded-[20px] border text-right flex items-center gap-3.5 cursor-pointer transition-all duration-200 ${
                    isSelected
                      ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_14px_32px_rgba(217,13,13,0.35)]'
                      : 'bg-[#170406]/95 hover:bg-[#220508] text-white border-white/[0.09] hover:border-[#FF4B4B]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_24px_rgba(0,0,0,0.45)]'
                  }`}
                >
                  <span
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[#8A0A0A] text-white'
                        : 'bg-[#260609] text-[#FF4B4B] border border-[#FF4B4B]/25 group-hover:bg-[#D90D0D] group-hover:text-white group-hover:border-transparent'
                    }`}
                  >
                    <BranchSvgIcon kind={bKey} />
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-sm sm:text-base font-black">{b.title}</div>
                    <div
                      className={`text-[11px] font-bold leading-snug ${
                        isSelected ? 'text-[#8A0A0A]/80' : 'text-[#E8D6D6]/65'
                      }`}
                    >
                      {b.subtitle}
                    </div>
                  </div>
                  <span
                    className={`text-sm font-black shrink-0 transition-transform group-hover:-translate-x-0.5 ${
                      isSelected ? 'text-[#8A0A0A]' : 'text-[#E8D6D6]/45 group-hover:text-white'
                    }`}
                  >
                    ←
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => handleChooseBranch('OTHER')}
              className="touch-press px-4 py-2 rounded-full bg-[#170406] hover:bg-[#240609] border border-white/[0.09] text-xs font-bold text-[#E8D6D6] hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
            >
              <BranchSvgIcon kind="OTHER" />
              <span>صف آخر أو عرض كل الشعب</span>
            </button>
            {effectiveInitialBranch && (
              <button
                type="button"
                onClick={() => setShowBranchPrompt(false)}
                className="px-3.5 py-2 rounded-full text-xs font-bold text-[#E8D6D6]/65 hover:text-white cursor-pointer transition-colors"
              >
                إلغاء
              </button>
            )}
          </div>
        </section>
      )}

      {/* Search, Grade Filter & Subject Pills */}
      {!showBranchPrompt && (
        <>
          <div className="space-y-3">
            {/* Search + Action Controls */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#E8D6D6]/45"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بكلمة من السؤال أو الإجابة..."
                  className="w-full pr-10 pl-9 py-2.5 rounded-2xl bg-[#160305] border border-white/[0.09] text-white placeholder:text-[#E8D6D6]/40 text-xs sm:text-sm focus:outline-none focus:border-[#FF4B4B]/60 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="مسح البحث"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#E8D6D6]/55 hover:text-white text-xs font-black cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {filteredQuizzes.length > 1 && !normQuery && (
                  <button
                    type="button"
                    onClick={expandOrCollapseAll}
                    className="touch-press h-10 px-3.5 rounded-2xl bg-[#160305] hover:bg-[#220508] border border-white/[0.09] text-[11px] font-bold text-[#E8D6D6] hover:text-white cursor-pointer transition-colors"
                  >
                    {filteredQuizzes.every((q, i) => isQuizExpanded(q.id, i)) ? 'طي الكل' : 'فتح الكل'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAllGradesBar((v) => !v)}
                  className={`touch-press h-10 px-3.5 rounded-2xl border text-[11px] font-bold cursor-pointer transition-colors ${
                    showAllGradesBar
                      ? 'bg-[#F4F0F0] border-white text-[#8A0A0A]'
                      : 'bg-[#160305] hover:bg-[#220508] border-white/[0.09] text-[#E8D6D6] hover:text-white'
                  }`}
                >
                  {showAllGradesBar ? 'إخفاء الصفوف' : 'تصفية الصف'}
                </button>
              </div>
            </div>

            {/* Optional Grade & Branch Filter Strip */}
            {showAllGradesBar && (
              <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-2xl bg-[#140305] border border-white/[0.08]">
                {(['ALL', '3', '2', '1'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setGradeFilter(g);
                      if (g !== '3') setBranchFilter('ALL');
                      setSubjectFilter('ALL');
                    }}
                    className={`touch-press px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                      gradeFilter === g
                        ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] text-[#E8D6D6]/80 hover:text-white'
                    }`}
                  >
                    {g === 'ALL' ? 'كل الصفوف' : GRADE_BADGE[g]}
                  </button>
                ))}
                {gradeFilter === '3' && (
                  <>
                    <span className="text-white/15 mx-1">|</span>
                    {(['ALL', 'BANKS', 'PROJECTS'] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => {
                          setBranchFilter(b);
                          setSubjectFilter('ALL');
                        }}
                        className={`touch-press px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                          branchFilter === b
                            ? 'bg-[#D90D0D] text-white'
                            : 'bg-white/[0.04] hover:bg-white/[0.08] text-[#E8D6D6]/80 hover:text-white'
                        }`}
                      >
                        {b === 'ALL' ? 'كل الشعب' : GRADE3_BRANCHES[b].title}
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}

            {/* Horizontal Subject Filter Pills */}
            {subjectTabs.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setSubjectFilter('ALL')}
                  className={`touch-press px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0 border ${
                    subjectFilter === 'ALL'
                      ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                      : 'bg-[#160305] border-white/[0.08] text-[#E8D6D6]/75 hover:text-white hover:border-white/20'
                  }`}
                >
                  كل المواد ({branchScopedQuizzes.length})
                </button>
                {subjectTabs.map((sub) => (
                  <button
                    key={sub.title}
                    type="button"
                    onClick={() => setSubjectFilter(sub.title)}
                    className={`touch-press px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0 flex items-center gap-1.5 border ${
                      subjectFilter === sub.title
                        ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                        : 'bg-[#160305] border-white/[0.08] text-[#E8D6D6]/75 hover:text-white hover:border-white/20'
                    }`}
                  >
                    <span>{sub.title}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none ${
                        subjectFilter === sub.title
                          ? 'bg-[#8A0A0A]/15 text-[#8A0A0A]'
                          : 'bg-white/[0.07] text-[#E8D6D6]/80'
                      }`}
                    >
                      {sub.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quizzes Cheat-Sheet List */}
          {filteredQuizzes.length === 0 ? (
            <div className="rounded-[22px] bg-[#160305]/85 border border-white/[0.08] p-8 sm:p-12 text-center space-y-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#260609] border border-[#FF4B4B]/25 text-[#FF4B4B] flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
                  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                  <path d="m9 14 2 2 4-4" />
                </svg>
              </div>
              <div className="space-y-1">
                <p className="text-base sm:text-lg font-black text-white">
                  لا توجد إجابات كويزات لهذا الاختيار حالياً
                </p>
                <p className="text-xs sm:text-sm text-[#E8D6D6]/65 max-w-md mx-auto leading-relaxed">
                  يتم نشر أسئلة وإجابات الكويزات هنا فور إضافتها من الإدارة، ويمكنك البحث أو تغيير الشعبة من الأعلى.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQuizzes.map((quiz, qIndex) => {
                const isExpanded = isQuizExpanded(quiz.id, qIndex);
                const branchMeta = quiz.branch ? GRADE3_BRANCHES[quiz.branch] : null;
                const showContextMeta = branchFilter === 'ALL' || gradeFilter === 'ALL';
                const visibleEntries = normQuery
                  ? (quiz.items || []).filter((e) =>
                      matchesArabicQuery(
                        `${e.question} ${e.answer} ${e.explanation || ''} ${(e.options || []).join(' ')} ${quiz.title} ${quiz.subjectTitle}`,
                        searchQuery
                      )
                    )
                  : quiz.items || [];

                return (
                  <article
                    key={quiz.id}
                    className="rounded-[20px] bg-[#160305]/95 border border-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_12px_32px_rgba(0,0,0,0.45)] overflow-hidden"
                  >
                    {/* Crisp Accordion Quiz Header */}
                    <div
                      onClick={() => toggleExpanded(quiz.id, qIndex)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleExpanded(quiz.id, qIndex);
                        }
                      }}
                      className="p-4 sm:p-5 bg-[#1B0407] hover:bg-[#230509] flex flex-wrap items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="flex-1 min-w-[180px] space-y-1.5 text-right">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#F4F0F0] text-[#8A0A0A] text-[10px] font-black">
                            {quiz.subjectTitle}
                          </span>
                          {showContextMeta && (
                            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] text-[10px] font-bold text-[#E8D6D6]/80">
                              {GRADE_BADGE[quiz.grade]}
                              {branchMeta ? ` · ${branchMeta.title}` : ''}
                            </span>
                          )}
                        </div>
                        <h2 className="text-sm sm:text-lg font-black text-white leading-snug">
                          {quiz.title}
                        </h2>
                        {quiz.description && isExpanded && (
                          <p className="text-xs text-[#E8D6D6]/65 leading-relaxed">
                            {quiz.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {quiz.externalUrl && (
                          <a
                            href={quiz.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="h-8 px-3 rounded-full bg-[#F4F0F0] hover:bg-white text-[#8A0A0A] text-[11px] font-black inline-flex items-center gap-1 transition-colors"
                          >
                            <span>فتح الرابط</span>
                            <span>←</span>
                          </a>
                        )}
                        <span className="h-8 px-3 rounded-full bg-[#0D0102]/80 border border-white/[0.09] text-xs font-bold text-[#E8D6D6] inline-flex items-center gap-1.5">
                          <span>{visibleEntries.length} سؤال</span>
                          <span className="text-[10px] text-[#E8D6D6]/60">{isExpanded ? '▲' : '▼'}</span>
                        </span>
                      </div>
                    </div>

                    {/* Rapid-Scan Q&A Rows */}
                    {isExpanded && (
                      <div className="p-3 sm:p-4 space-y-2.5 bg-[#0D0102]/45 border-t border-white/[0.07]">
                        {visibleEntries.length === 0 ? (
                          <p className="text-xs text-[#E8D6D6]/55 text-center py-4">
                            لا توجد أسئلة مطابقة داخل هذا الكويز.
                          </p>
                        ) : (
                          visibleEntries.map((entry, idx) => {
                            const hasOptions = Array.isArray(entry.options) && entry.options.length > 0;
                            const normAns = normalizeArabicSearch(entry.answer);
                            const matchedOption =
                              hasOptions &&
                              entry.options!.some((o) => normalizeArabicSearch(o) === normAns);

                            return (
                              <div
                                key={entry.id}
                                className="rounded-2xl bg-[#130305] border border-white/[0.07] p-3.5 sm:p-4 space-y-3"
                              >
                                <div className="flex items-start justify-between gap-2.5">
                                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                    <span className="w-6 h-6 rounded-lg bg-white/[0.07] border border-white/[0.08] text-[#E8D6D6] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                                      {idx + 1}
                                    </span>
                                    <h3 className="text-xs sm:text-sm font-black text-white leading-relaxed whitespace-pre-wrap">
                                      {entry.question}
                                    </h3>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => void handleCopy(entry.id, entry.answer)}
                                    className={`touch-press h-7 px-2.5 rounded-full border text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                                      copiedId === entry.id
                                        ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200'
                                        : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.09] text-[#E8D6D6] hover:text-white'
                                    }`}
                                  >
                                    {copiedId === entry.id ? 'تم النسخ ✓' : 'نسخ'}
                                  </button>
                                </div>

                                {hasOptions && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:pr-8">
                                    {entry.options!.map((opt, optIdx) => {
                                      const isCorrectOpt = normalizeArabicSearch(opt) === normAns;
                                      return (
                                        <div
                                          key={optIdx}
                                          className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-2 ${
                                            isCorrectOpt
                                              ? 'bg-emerald-950/65 border-emerald-400/60 text-emerald-100'
                                              : 'bg-[#0D0102]/50 border-white/[0.05] text-[#E8D6D6]/45'
                                          }`}
                                        >
                                          {isCorrectOpt && (
                                            <span className="text-emerald-300 font-black shrink-0">✓</span>
                                          )}
                                          <span>{opt}</span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {(!hasOptions || !matchedOption) && (
                                  <div className="sm:pr-8">
                                    <div className="px-3.5 py-2.5 rounded-xl bg-emerald-950/45 border border-emerald-400/40 text-xs sm:text-sm font-black text-emerald-100 leading-relaxed whitespace-pre-wrap flex items-start gap-2">
                                      <span className="text-emerald-300 shrink-0">✓</span>
                                      <span className="text-white">{entry.answer}</span>
                                    </div>
                                  </div>
                                )}

                                {entry.explanation && (
                                  <div className="sm:pr-8">
                                    <div className="px-3.5 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-[11px] sm:text-xs text-[#E8D6D6]/75 leading-relaxed whitespace-pre-wrap">
                                      <span className="font-black text-[#FF4B4B] ml-1.5">توضيح:</span>
                                      {entry.explanation}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default QuizAnswersView;
