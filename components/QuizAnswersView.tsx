import React, { useEffect, useMemo, useState } from 'react';
import { Grade, Grade3Branch, QuizItem } from '../types';
import { GRADE3_BRANCHES } from '../services/siteSettings';
import { matchesArabicQuery, normalizeArabicSearch } from '../services/quizAnswersService';
import { StudentBranchChoice } from '../services/registrationService';
import Glossy3DObject from './Glossy3DObject';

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

  // Sync if studentBranch changes externally (e.g. from StudentIdentity edit)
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

  // Quizzes matching active grade & branch (used to build clean Subject Tabs)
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

  // Reset invalid subjectFilter if switching branch drops that subject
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

  const activeBranchChip =
    branchFilter !== 'ALL' && gradeFilter === '3'
      ? `${GRADE3_BRANCHES[branchFilter].icon} شعبتك: ${GRADE3_BRANCHES[branchFilter].title}`
      : gradeFilter !== 'ALL'
        ? GRADE_BADGE[gradeFilter]
        : '📚 كل الصفوف والشعب';

  return (
    <div
      className="w-full max-w-4xl mx-auto flex flex-col gap-4 sm:gap-5 py-2 sm:py-4 px-1 sm:px-2 pb-safe text-right"
      dir="rtl"
    >
      {/* Clean Hero Header */}
      <section className="relative red-glass-panel holo-border rounded-2xl p-4 sm:p-6 overflow-hidden animate-pop-spring">
        <div
          className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full blur-[80px] opacity-50"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, transparent 72%)' }}
        />
        <div className="pointer-events-none hidden sm:block absolute -bottom-7 -left-5 w-24 h-24 animate-float-slow opacity-80">
          <Glossy3DObject type="target" blurred className="w-full h-full rotate-6" />
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="touch-press px-3.5 sm:px-4 py-2 rounded-2xl bg-[#2A0306]/90 hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <span>←</span>
            <span>رجوع</span>
          </button>

          <div className="text-center flex-1 min-w-[190px] space-y-1">
            <h1 className="text-xl sm:text-3xl font-black text-white tracking-tight">
              إجابات <span className="red-glow-underline">الكويزات</span>
            </h1>
            <p className="text-[11px] sm:text-xs text-[#E8D6D6]/80 font-bold">
              {filteredQuizzes.length} كويز متاح • {totalEntriesCount} سؤال بإجابته
            </p>
          </div>

          {!showBranchPrompt ? (
            <button
              type="button"
              onClick={() => setShowBranchPrompt(true)}
              className="touch-press px-3 py-1.5 rounded-xl bg-[#2A0306]/90 hover:bg-[#6E0508] border border-[#FF4B4B]/40 text-[11px] sm:text-xs font-black text-white flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              title="تغيير الشعبة"
            >
              <span>{activeBranchChip}</span>
              <span className="text-[#FF4B4B]">✎</span>
            </button>
          ) : (
            <div className="hidden sm:block w-20" />
          )}
        </div>
      </section>

      {/* Ask Student About Their Branch (Dedicated Clean Step) */}
      {showBranchPrompt && (
        <section className="red-glass-panel holo-border rounded-2xl p-5 sm:p-7 text-center space-y-5 animate-card-3d-in">
          <div className="space-y-1.5 max-w-lg mx-auto">
            <span className="inline-block px-3 py-1 rounded-full bg-[#D90D0D]/30 border border-[#FF4B4B]/50 text-[11px] font-black text-white">
              👋 خطوة سريعة لترتيب المواد
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              أنت في أي <span className="red-glow-underline">شعبة</span>؟
            </h2>
            <p className="text-xs sm:text-sm text-[#E8D6D6]/80 font-medium leading-relaxed">
              اختر شعبتك علشان نرتبلك التابات والمواد الخاصة بيك بس بدون زحمة أو تشتيت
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
                  className={`touch-press p-4 sm:p-5 rounded-2xl border text-right flex items-center gap-3.5 cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_0_24px_rgba(255,75,75,0.45)]'
                      : 'bg-[#2A0306]/75 hover:bg-[#6E0508]/80 text-white border-[#FF4B4B]/35 hover:border-[#FF4B4B]'
                  }`}
                >
                  <span
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0 ${
                      isSelected ? 'bg-[#8A0A0A]/10' : 'bg-[#0D0102]/70 border border-[#FF4B4B]/25'
                    }`}
                  >
                    {b.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-base sm:text-lg font-black">{b.title}</div>
                    <div
                      className={`text-[11px] font-bold leading-snug ${
                        isSelected ? 'text-[#8A0A0A]/80' : 'text-[#E8D6D6]/75'
                      }`}
                    >
                      {b.subtitle}
                    </div>
                  </div>
                  <span className="text-sm font-black shrink-0">←</span>
                </button>
              );
            })}
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleChooseBranch('OTHER')}
              className="px-4 py-2 rounded-xl bg-[#0D0102]/75 hover:bg-[#2A0306] border border-[#FF4B4B]/25 text-xs font-black text-[#E8D6D6] hover:text-white cursor-pointer transition-colors"
            >
              📚 صف آخر أو عرض كل الشعب
            </button>
            {effectiveInitialBranch && (
              <button
                type="button"
                onClick={() => setShowBranchPrompt(false)}
                className="px-3 py-2 text-xs font-bold text-[#E8D6D6]/70 hover:text-white cursor-pointer"
              >
                إلغاء
              </button>
            )}
          </div>
        </section>
      )}

      {/* Clean Subject Tabs & Search (when not picking branch) */}
      {!showBranchPrompt && (
        <>
          <section className="red-glass-panel rounded-2xl p-3.5 sm:p-4 space-y-3">
            {/* Search + Advanced Grade toggle */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بكلمة من السؤال أو الإجابة..."
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-white placeholder:text-[#E8D6D6]/45 text-xs sm:text-sm focus:outline-none focus:border-[#FF4B4B]"
              />
              <div className="flex items-center gap-2 shrink-0">
                {filteredQuizzes.length > 1 && !normQuery && (
                  <button
                    type="button"
                    onClick={expandOrCollapseAll}
                    className="px-3 py-2.5 rounded-xl bg-[#2A0306]/85 border border-[#FF4B4B]/30 text-[11px] font-black text-[#E8D6D6] hover:text-white cursor-pointer"
                  >
                    {filteredQuizzes.every((q, i) => isQuizExpanded(q.id, i)) ? 'طي الكل' : 'فتح الكل'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAllGradesBar((v) => !v)}
                  className={`px-3 py-2.5 rounded-xl border text-[11px] font-black cursor-pointer transition-colors ${
                    showAllGradesBar
                      ? 'bg-[#D90D0D] border-[#FF4B4B] text-white'
                      : 'bg-[#0D0102]/80 border-[#FF4B4B]/30 text-[#E8D6D6] hover:text-white'
                  }`}
                >
                  {showAllGradesBar ? 'إخفاء الصفوف' : 'تصفية الصف'}
                </button>
              </div>
            </div>

            {/* Optional Grade & Branch Filter Row */}
            {showAllGradesBar && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#FF4B4B]/15">
                {(['ALL', '3', '2', '1'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setGradeFilter(g);
                      if (g !== '3') setBranchFilter('ALL');
                      setSubjectFilter('ALL');
                    }}
                    className={`touch-press px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                      gradeFilter === g
                        ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                        : 'bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-[#E8D6D6]'
                    }`}
                  >
                    {g === 'ALL' ? 'كل الصفوف' : GRADE_BADGE[g]}
                  </button>
                ))}
                {gradeFilter === '3' && (
                  <>
                    <span className="text-[#FF4B4B]/60 mx-1">|</span>
                    {(['ALL', 'BANKS', 'PROJECTS'] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => {
                          setBranchFilter(b);
                          setSubjectFilter('ALL');
                        }}
                        className={`touch-press px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                          branchFilter === b
                            ? 'bg-[#D90D0D] text-white'
                            : 'bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-[#E8D6D6]'
                        }`}
                      >
                        {b === 'ALL' ? 'كل الشعب' : `${GRADE3_BRANCHES[b].icon} ${GRADE3_BRANCHES[b].badge}`}
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}

            {/* Clean Subject Tabs */}
            {subjectTabs.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 border-t border-[#FF4B4B]/15">
                <button
                  type="button"
                  onClick={() => setSubjectFilter('ALL')}
                  className={`touch-press px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap cursor-pointer transition-all shrink-0 ${
                    subjectFilter === 'ALL'
                      ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_12px_rgba(255,75,75,0.35)]'
                      : 'bg-[#2A0306]/70 border border-[#FF4B4B]/20 text-[#E8D6D6] hover:text-white'
                  }`}
                >
                  كل المواد ({branchScopedQuizzes.length})
                </button>
                {subjectTabs.map((sub) => (
                  <button
                    key={sub.title}
                    type="button"
                    onClick={() => setSubjectFilter(sub.title)}
                    className={`touch-press px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap cursor-pointer transition-all shrink-0 flex items-center gap-1.5 ${
                      subjectFilter === sub.title
                        ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_12px_rgba(255,75,75,0.35)]'
                        : 'bg-[#2A0306]/70 border border-[#FF4B4B]/20 text-[#E8D6D6] hover:text-white'
                    }`}
                  >
                    <span>{sub.title}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                        subjectFilter === sub.title
                          ? 'bg-[#8A0A0A]/15 text-[#8A0A0A]'
                          : 'bg-[#0D0102]/70 text-[#E8D6D6]/80'
                      }`}
                    >
                      {sub.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Quizzes Accordion List */}
          {filteredQuizzes.length === 0 ? (
            <div className="red-glass-panel rounded-2xl p-10 text-center space-y-2.5">
              <span className="text-4xl block">📝</span>
              <p className="text-base sm:text-xl font-black text-white">
                لا توجد إجابات كويزات مضافة لهذا الاختيار حالياً
              </p>
              <p className="text-xs sm:text-sm text-[#E8D6D6]/75 max-w-md mx-auto">
                يتم نشر أسئلة وإجابات الكويزات هنا فور إضافتها من الإدارة.
              </p>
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
                    className="red-glass-panel holo-border rounded-2xl overflow-hidden"
                  >
                    {/* Crisp Quiz Accordion Header */}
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
                      className="p-3.5 sm:p-4 bg-[#2A0306]/65 hover:bg-[#2A0306]/90 flex flex-wrap items-center justify-between gap-2.5 cursor-pointer transition-colors"
                    >
                      <div className="flex-1 min-w-[180px] space-y-1 text-right">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[10px] font-black">
                            {quiz.subjectTitle}
                          </span>
                          {showContextMeta && (
                            <span className="px-2 py-0.5 rounded-lg bg-[#0D0102]/70 border border-white/10 text-[10px] font-bold text-[#E8D6D6]/80">
                              {GRADE_BADGE[quiz.grade]}
                              {branchMeta ? ` • ${branchMeta.badge}` : ''}
                            </span>
                          )}
                        </div>
                        <h2 className="text-sm sm:text-lg font-black text-white leading-snug">
                          {quiz.title}
                        </h2>
                        {quiz.description && isExpanded && (
                          <p className="text-[11px] sm:text-xs text-[#E8D6D6]/75">{quiz.description}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {quiz.externalUrl && (
                          <a
                            href={quiz.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="px-2.5 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black"
                          >
                            🔗 الرابط
                          </a>
                        )}
                        <span className="px-3 py-1.5 rounded-xl bg-[#0D0102]/75 border border-[#FF4B4B]/25 text-xs font-black text-white">
                          {visibleEntries.length} سؤال {isExpanded ? '▲' : '▼'}
                        </span>
                      </div>
                    </div>

                    {/* Clean Distraction-Free Q&A List */}
                    {isExpanded && (
                      <div className="p-3 sm:p-4 space-y-2.5 bg-[#0D0102]/55 border-t border-[#FF4B4B]/15">
                        {visibleEntries.length === 0 ? (
                          <p className="text-xs text-[#E8D6D6]/60 text-center py-4">
                            لا توجد أسئلة داخل هذا الكويز بعد.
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
                                className="rounded-xl bg-[#160406]/90 border border-white/10 p-3.5 sm:p-4 space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-2.5">
                                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                    <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                                      {idx + 1}
                                    </span>
                                    <h3 className="text-xs sm:text-sm font-black text-white leading-relaxed whitespace-pre-wrap">
                                      {entry.question}
                                    </h3>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => void handleCopy(entry.id, entry.answer)}
                                    className="px-2.5 py-1 rounded-lg bg-[#2A0306] border border-white/15 text-[10px] font-black text-[#E8D6D6] hover:text-white cursor-pointer shrink-0"
                                  >
                                    {copiedId === entry.id ? 'تم النسخ ✓' : '📋 نسخ'}
                                  </button>
                                </div>

                                {hasOptions && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-0 sm:pr-9">
                                    {entry.options!.map((opt, optIdx) => {
                                      const isCorrectOpt = normalizeArabicSearch(opt) === normAns;
                                      return (
                                        <div
                                          key={optIdx}
                                          className={`px-3 py-2 rounded-lg text-xs font-bold border ${
                                            isCorrectOpt
                                              ? 'bg-emerald-950/75 border-emerald-400/65 text-emerald-100'
                                              : 'bg-[#0D0102]/50 border-white/10 text-[#E8D6D6]/55'
                                          }`}
                                        >
                                          {isCorrectOpt ? '✓ ' : ''}
                                          {opt}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {(!hasOptions || !matchedOption) && (
                                  <div className="pr-0 sm:pr-9">
                                    <div className="px-3 py-2 rounded-lg bg-emerald-950/50 border border-emerald-500/45 text-xs sm:text-sm font-black text-emerald-100 leading-relaxed whitespace-pre-wrap">
                                      <span className="text-emerald-300 ml-1.5">✅ الإجابة:</span>
                                      <span className="text-white">{entry.answer}</span>
                                    </div>
                                  </div>
                                )}

                                {entry.explanation && (
                                  <div className="pr-0 sm:pr-9">
                                    <div className="px-3 py-2 rounded-lg bg-[#0D0102]/65 border border-white/10 text-[11px] sm:text-xs text-[#E8D6D6]/85 leading-relaxed whitespace-pre-wrap">
                                      <span className="font-black text-[#FF4B4B] ml-1">💡</span>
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
