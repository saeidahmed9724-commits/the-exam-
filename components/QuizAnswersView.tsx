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
    'aria-hidden': true as const,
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
      {/* Top Bar: Accessible >= 44px Controls + Clear Visual Hierarchy */}
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.1]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="touch-press min-h-[44px] px-4 rounded-full bg-[#190507] hover:bg-[#2A070B] border border-white/[0.12] hover:border-white/30 text-xs font-black text-[#F4E6E6] hover:text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
            <span>رجوع</span>
          </button>

          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-black text-white tracking-tight truncate">
              إجابات الكويزات
            </h1>
            <p className="text-xs font-bold text-[#D9C2C2] tabular-nums">
              {filteredQuizzes.length} كويز متاح · {totalEntriesCount} سؤال بإجابته
            </p>
          </div>
        </div>

        {!showBranchPrompt && (
          <button
            type="button"
            onClick={() => setShowBranchPrompt(true)}
            className="touch-press min-h-[44px] px-4 rounded-full bg-[#190507] hover:bg-[#270609] border border-white/[0.12] hover:border-[#FF4B4B]/55 text-xs font-black text-white inline-flex items-center gap-2 cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
            title="تغيير الشعبة"
          >
            <span className="w-2 h-2 rounded-full bg-[#FF4B4B]" aria-hidden="true" />
            <span>{activeBranchLabel}</span>
            <span className="text-[#D9C2C2] text-[11px] font-bold">تغيير</span>
          </button>
        )}
      </header>

      {/* Ask Student About Their Branch (Accessible SelectionCard Step) */}
      {showBranchPrompt && (
        <section
          className="py-4 sm:py-6 space-y-6 text-center animate-card-3d-in motion-reduce:animate-none"
          aria-labelledby="branch-prompt-heading"
        >
          <div className="space-y-2 max-w-md mx-auto">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] border border-white/[0.12] text-xs font-bold text-[#F4E6E6]">
              <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
              </svg>
              <span>تخصيص الكويزات</span>
            </span>
            <h2 id="branch-prompt-heading" className="text-xl sm:text-3xl font-black text-white tracking-tight">
              أنت في أي شعبة؟
            </h2>
            <p className="text-xs sm:text-sm text-[#D9C2C2] font-medium leading-relaxed">
              اختر شعبتك مرة واحدة علشان نعرضلك موادك وكويزاتك بس بدون تشتيت
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-xl mx-auto">
            {(['BANKS', 'PROJECTS'] as Grade3Branch[]).map((bKey) => {
              const b = GRADE3_BRANCHES[bKey];
              const isSelected = branchFilter === bKey && gradeFilter === '3';
              return (
                <button
                  key={bKey}
                  type="button"
                  onClick={() => handleChooseBranch(bKey)}
                  aria-pressed={isSelected}
                  className={`group touch-press min-h-[76px] p-4 sm:p-5 rounded-[20px] border text-right flex items-center gap-3.5 cursor-pointer transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                    isSelected
                      ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_14px_32px_rgba(217,13,13,0.35)]'
                      : 'bg-[#190507] hover:bg-[#26070A] text-white border-white/[0.12] hover:border-[#FF4B4B]/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_24px_rgba(0,0,0,0.45)]'
                  }`}
                >
                  <span
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[#8A0A0A] text-white'
                        : 'bg-[#2B070B] text-[#FF4B4B] border border-[#FF4B4B]/30 group-hover:bg-[#D90D0D] group-hover:text-white group-hover:border-transparent'
                    }`}
                  >
                    <BranchSvgIcon kind={bKey} />
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-sm sm:text-base font-black">{b.title}</div>
                    <div
                      className={`text-xs font-bold leading-snug ${
                        isSelected ? 'text-[#6E0508]' : 'text-[#D9C2C2]'
                      }`}
                    >
                      {b.subtitle}
                    </div>
                  </div>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className={`shrink-0 transition-transform group-hover:-translate-x-0.5 motion-reduce:transform-none ${
                      isSelected ? 'text-[#8A0A0A]' : 'text-[#D9C2C2] group-hover:text-white'
                    }`}
                  >
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => handleChooseBranch('OTHER')}
              className="touch-press min-h-[44px] px-4 rounded-full bg-[#190507] hover:bg-[#26070A] border border-white/[0.12] text-xs font-bold text-[#F4E6E6] hover:text-white inline-flex items-center gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
            >
              <BranchSvgIcon kind="OTHER" />
              <span>صف آخر أو عرض كل الشعب</span>
            </button>
            {effectiveInitialBranch && (
              <button
                type="button"
                onClick={() => setShowBranchPrompt(false)}
                className="min-h-[44px] px-4 rounded-full text-xs font-bold text-[#D9C2C2] hover:text-white cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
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
            <div className="flex flex-col sm:flex-row gap-2.5">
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
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#D9C2C2]"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <label htmlFor="quiz-answers-search" className="sr-only">
                  ابحث بكلمة من السؤال أو الإجابة
                </label>
                <input
                  id="quiz-answers-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بكلمة من السؤال أو الإجابة..."
                  className="w-full min-h-[44px] pr-10 pl-10 py-2.5 rounded-2xl bg-[#160305] border border-white/[0.12] text-white placeholder:text-[#C9B0B0] text-xs sm:text-sm focus:outline-none focus:border-[#FF4B4B] focus:ring-2 focus:ring-[#FF4B4B]/25 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="مسح البحث"
                    className="absolute left-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#D9C2C2] hover:text-white hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {filteredQuizzes.length > 1 && !normQuery && (
                  <button
                    type="button"
                    onClick={expandOrCollapseAll}
                    className="touch-press min-h-[44px] px-4 rounded-2xl bg-[#160305] hover:bg-[#220508] border border-white/[0.12] text-xs font-bold text-[#F4E6E6] hover:text-white cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
                  >
                    {filteredQuizzes.every((q, i) => isQuizExpanded(q.id, i)) ? 'طي الكل' : 'فتح الكل'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAllGradesBar((v) => !v)}
                  aria-expanded={showAllGradesBar}
                  className={`touch-press min-h-[44px] px-4 rounded-2xl border text-xs font-black cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                    showAllGradesBar
                      ? 'bg-[#F4F0F0] border-white text-[#8A0A0A]'
                      : 'bg-[#160305] hover:bg-[#220508] border-white/[0.12] text-[#F4E6E6] hover:text-white'
                  }`}
                >
                  {showAllGradesBar ? 'إخفاء الصفوف' : 'تصفية الصف'}
                </button>
              </div>
            </div>

            {/* Optional Grade & Branch Filter Strip */}
            {showAllGradesBar && (
              <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-[#150305] border border-white/[0.1]">
                {(['ALL', '3', '2', '1'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setGradeFilter(g);
                      if (g !== '3') setBranchFilter('ALL');
                      setSubjectFilter('ALL');
                    }}
                    aria-pressed={gradeFilter === g}
                    className={`touch-press min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                      gradeFilter === g
                        ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                        : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#F4E6E6] hover:text-white'
                    }`}
                  >
                    {g === 'ALL' ? 'كل الصفوف' : GRADE_BADGE[g]}
                  </button>
                ))}
                {gradeFilter === '3' && (
                  <>
                    <span className="text-white/20 mx-0.5" aria-hidden="true">|</span>
                    {(['ALL', 'BANKS', 'PROJECTS'] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => {
                          setBranchFilter(b);
                          setSubjectFilter('ALL');
                        }}
                        aria-pressed={branchFilter === b}
                        className={`touch-press min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                          branchFilter === b
                            ? 'bg-[#D90D0D] text-white'
                            : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#F4E6E6] hover:text-white'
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
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setSubjectFilter('ALL')}
                  aria-pressed={subjectFilter === 'ALL'}
                  className={`touch-press min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                    subjectFilter === 'ALL'
                      ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                      : 'bg-[#160305] border-white/[0.1] text-[#F4E6E6] hover:text-white hover:border-white/25'
                  }`}
                >
                  كل المواد ({branchScopedQuizzes.length})
                </button>
                {subjectTabs.map((sub) => (
                  <button
                    key={sub.title}
                    type="button"
                    onClick={() => setSubjectFilter(sub.title)}
                    aria-pressed={subjectFilter === sub.title}
                    className={`touch-press min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0 inline-flex items-center gap-1.5 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                      subjectFilter === sub.title
                        ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                        : 'bg-[#160305] border-white/[0.1] text-[#F4E6E6] hover:text-white hover:border-white/25'
                    }`}
                  >
                    <span>{sub.title}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none tabular-nums ${
                        subjectFilter === sub.title
                          ? 'bg-[#8A0A0A]/15 text-[#8A0A0A]'
                          : 'bg-white/[0.1] text-[#F4E6E6]'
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
            <div className="rounded-[22px] bg-[#160305]/90 border border-white/[0.1] p-8 sm:p-12 text-center space-y-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#2A060A] border border-[#FF4B4B]/30 text-[#FF4B4B] flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
                  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                  <path d="m9 14 2 2 4-4" />
                </svg>
              </div>
              <div className="space-y-1.5">
                <p className="text-base sm:text-lg font-black text-white">
                  لا توجد إجابات كويزات لهذا الاختيار حالياً
                </p>
                <p className="text-xs sm:text-sm text-[#D9C2C2] max-w-md mx-auto leading-relaxed">
                  يتم نشر أسئلة وإجابات الكويزات هنا فور إضافتها من الإدارة، ويمكنك البحث أو تغيير الشعبة من الأعلى.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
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
                    className="rounded-[22px] bg-[#160305] border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_12px_32px_rgba(0,0,0,0.45)] overflow-hidden"
                  >
                    {/* Native Accessible Accordion Header */}
                    <div className="p-4 sm:p-5 bg-[#1D0407] flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(quiz.id, qIndex)}
                        aria-expanded={isExpanded}
                        className="flex-1 min-w-[200px] text-right flex flex-wrap items-center justify-between gap-3 cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
                      >
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black">
                              {quiz.subjectTitle}
                            </span>
                            {showContextMeta && (
                              <span className="px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/[0.1] text-[11px] font-bold text-[#F4E6E6]">
                                {GRADE_BADGE[quiz.grade]}
                                {branchMeta ? ` · ${branchMeta.title}` : ''}
                              </span>
                            )}
                          </div>
                          <h2 className="text-sm sm:text-lg font-black text-white leading-snug">
                            {quiz.title}
                          </h2>
                          {quiz.description && isExpanded && (
                            <p className="text-xs text-[#D9C2C2] leading-relaxed">
                              {quiz.description}
                            </p>
                          )}
                        </div>

                        <span className="min-h-[36px] px-3 rounded-full bg-[#0D0102] border border-white/[0.12] text-xs font-bold text-[#F4E6E6] inline-flex items-center gap-2 shrink-0 tabular-nums">
                          <span>{visibleEntries.length} سؤال</span>
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                            className={`transition-transform duration-200 motion-reduce:transition-none ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          >
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        </span>
                      </button>

                      {quiz.externalUrl && (
                        <a
                          href={quiz.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3.5 rounded-full bg-[#F4F0F0] hover:bg-white text-[#8A0A0A] text-xs font-black inline-flex items-center gap-1.5 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
                        >
                          <span>فتح الرابط</span>
                          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="m15 18-6-6 6-6" />
                          </svg>
                        </a>
                      )}
                    </div>

                    {/* Rapid-Scan Q&A Rows */}
                    {isExpanded && (
                      <div className="p-3 sm:p-4 space-y-3 bg-[#0D0102]/55 border-t border-white/[0.08]">
                        {visibleEntries.length === 0 ? (
                          <p className="text-xs text-[#D9C2C2] text-center py-5">
                            لا توجد أسئلة مطابقة داخل هذا الكويز.
                          </p>
                        ) : (
                          visibleEntries.map((entry, idx) => {
                            const hasOptions = Array.isArray(entry.options) && entry.options.length > 0;
                            const normAns = normalizeArabicSearch(entry.answer);
                            const matchedOption =
                              hasOptions &&
                              entry.options!.some((o) => normalizeArabicSearch(o) === normAns);
                            const isCopied = copiedId === entry.id;

                            return (
                              <div
                                key={entry.id}
                                className="rounded-2xl bg-[#150305] border border-white/[0.09] p-3.5 sm:p-4 space-y-3"
                              >
                                <div className="flex items-start justify-between gap-2.5">
                                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                    <span className="w-7 h-7 rounded-lg bg-[#2A060A] border border-white/[0.12] text-[#F4E6E6] font-black text-xs flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                                      {idx + 1}
                                    </span>
                                    <h3 className="text-sm sm:text-base font-black text-white leading-relaxed whitespace-pre-wrap">
                                      {entry.question}
                                    </h3>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => void handleCopy(entry.id, entry.answer)}
                                    aria-label={isCopied ? 'تم نسخ الإجابة' : 'نسخ الإجابة'}
                                    className={`touch-press min-h-[36px] px-3 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                                      isCopied
                                        ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-100'
                                        : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.12] text-[#F4E6E6] hover:text-white'
                                    }`}
                                  >
                                    {isCopied ? (
                                      <>
                                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                          <polyline points="20 6 9 17 4 12" />
                                        </svg>
                                        <span>تم النسخ</span>
                                      </>
                                    ) : (
                                      <>
                                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                          <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                                          <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                                        </svg>
                                        <span>نسخ</span>
                                      </>
                                    )}
                                  </button>
                                </div>

                                {hasOptions && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:pr-9">
                                    {entry.options!.map((opt, optIdx) => {
                                      const isCorrectOpt = normalizeArabicSearch(opt) === normAns;
                                      return (
                                        <div
                                          key={optIdx}
                                          className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border flex items-center gap-2 ${
                                            isCorrectOpt
                                              ? 'bg-emerald-950/75 border-emerald-400/75 text-emerald-50'
                                              : 'bg-[#0D0102]/65 border-white/[0.07] text-[#CBB3B3]'
                                          }`}
                                        >
                                          {isCorrectOpt && (
                                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-emerald-300 shrink-0">
                                              <polyline points="20 6 9 17 4 12" />
                                            </svg>
                                          )}
                                          <span>{opt}</span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {(!hasOptions || !matchedOption) && (
                                  <div className="sm:pr-9">
                                    <div className="px-3.5 py-2.5 rounded-xl bg-emerald-950/55 border border-emerald-400/50 border-r-4 border-r-emerald-400 text-xs sm:text-sm font-black text-white leading-relaxed whitespace-pre-wrap flex items-start gap-2">
                                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-emerald-300 shrink-0 mt-0.5">
                                        <polyline points="20 6 9 17 4 12" />
                                      </svg>
                                      <span>{entry.answer}</span>
                                    </div>
                                  </div>
                                )}

                                {entry.explanation && (
                                  <div className="sm:pr-9">
                                    <div className="px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-[#E8D6D6] leading-relaxed whitespace-pre-wrap">
                                      <span className="font-black text-[#FF6B6B] ml-1.5">توضيح:</span>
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
