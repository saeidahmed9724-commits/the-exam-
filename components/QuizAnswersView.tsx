import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Grade, Grade3Branch, QuizItem } from '../types';
import { GRADE3_BRANCHES } from '../services/siteSettings';
import { matchesArabicQuery, normalizeArabicSearch } from '../services/quizAnswersService';
import Glossy3DObject from './Glossy3DObject';

interface QuizAnswersViewProps {
  quizzes: QuizItem[];
  onBack: () => void;
  initialGrade?: Grade | null;
  initialBranch?: Grade3Branch | null;
  initialSubjectTitle?: string | null;
  compact?: boolean;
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
  compact = false,
}) => {
  const [gradeFilter, setGradeFilter] = useState<Grade | 'ALL'>(initialGrade || 'ALL');
  const [branchFilter, setBranchFilter] = useState<Grade3Branch | 'ALL'>(
    initialGrade === '3' && initialBranch ? initialBranch : 'ALL'
  );
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubjectTitle || 'ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Document Picture-in-Picture (Always-on-Top Floating Window) state
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const pipWindowRef = useRef<Window | null>(null);

  useEffect(() => {
    return () => {
      try {
        pipWindowRef.current?.close();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const openFloatingWindow = async () => {
    // If already open, close it cleanly
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
      pipWindowRef.current = null;
      setPipContainer(null);
      return;
    }

    const dpip = (window as any).documentPictureInPicture;
    if (dpip && typeof dpip.requestWindow === 'function') {
      try {
        const pipWin: Window = await dpip.requestWindow({
          width: 420,
          height: 640,
        });
        pipWin.document.documentElement.lang = 'ar';
        pipWin.document.documentElement.dir = 'rtl';
        pipWin.document.title = 'إجابات الكويزات — نافذة عائمة';
        pipWin.document.body.style.backgroundColor = '#0D0102';
        pipWin.document.body.style.color = '#FFFFFF';
        pipWin.document.body.style.margin = '0';
        pipWin.document.body.style.fontFamily = "'Cairo', 'Inter', sans-serif";

        // Copy stylesheets into the PiP window for crisp styling
        Array.from(document.styleSheets).forEach((sheet) => {
          try {
            const cssText = Array.from(sheet.cssRules)
              .map((rule) => rule.cssText)
              .join('\n');
            const style = pipWin.document.createElement('style');
            style.textContent = cssText;
            pipWin.document.head.appendChild(style);
          } catch {
            if (sheet.href) {
              const link = pipWin.document.createElement('link');
              link.rel = 'stylesheet';
              link.href = sheet.href;
              pipWin.document.head.appendChild(link);
            }
          }
        });

        const mount = pipWin.document.createElement('div');
        mount.id = 'pip-quiz-root';
        pipWin.document.body.appendChild(mount);

        pipWin.addEventListener('pagehide', () => {
          pipWindowRef.current = null;
          setPipContainer(null);
        });

        pipWindowRef.current = pipWin;
        setPipContainer(mount);
        return;
      } catch {
        // Fall through to compact popup window if user/browser blocks PiP
      }
    }

    // Fallback for Safari/Firefox/Mobile: open compact pop-out window on our own #quiz-mini route
    const popupUrl = `${window.location.origin}${window.location.pathname}#quiz-mini`;
    window.open(
      popupUrl,
      'ExamCommunityQuizMini',
      'width=430,height=660,resizable=yes,scrollbars=yes'
    );
  };

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    quizzes.forEach((q) => {
      if (gradeFilter !== 'ALL' && q.grade !== gradeFilter) return;
      if (gradeFilter === '3' && branchFilter !== 'ALL' && q.branch && q.branch !== branchFilter) {
        return;
      }
      if (q.subjectTitle.trim()) set.add(q.subjectTitle.trim());
    });
    return Array.from(set);
  }, [quizzes, gradeFilter, branchFilter]);

  const normQuery = useMemo(() => normalizeArabicSearch(searchQuery), [searchQuery]);

  const filteredQuizzes = useMemo(() => {
    return quizzes
      .filter((quiz) => {
        if (gradeFilter !== 'ALL' && quiz.grade !== gradeFilter) return false;
        if (
          gradeFilter === '3' &&
          branchFilter !== 'ALL' &&
          quiz.branch &&
          quiz.branch !== branchFilter
        ) {
          return false;
        }
        if (subjectFilter !== 'ALL' && quiz.subjectTitle.trim() !== subjectFilter) return false;
        if (!normQuery) return true;
        if (
          matchesArabicQuery(`${quiz.title} ${quiz.subjectTitle}`, searchQuery)
        ) {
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
  }, [quizzes, gradeFilter, branchFilter, subjectFilter, normQuery]);

  const totalEntriesCount = useMemo(
    () => filteredQuizzes.reduce((acc, q) => acc + (q.items?.length || 0), 0),
    [filteredQuizzes]
  );

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? true),
    }));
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

  const renderQuizBody = (isFloatingLayout: boolean) => (
    <div
      className={
        isFloatingLayout
          ? 'min-h-screen bg-[#0D0102] text-white p-3 space-y-3 text-right'
          : 'w-full max-w-4xl mx-auto flex flex-col gap-5 sm:gap-6 py-2 sm:py-4 px-1 sm:px-2 pb-safe text-right'
      }
      dir="rtl"
    >
      {/* Hero Banner */}
      {!isFloatingLayout ? (
        <section className="relative red-glass-panel holo-border rounded-2xl p-4 sm:p-7 overflow-hidden animate-pop-spring">
          <div
            className="pointer-events-none absolute -top-20 -right-20 w-60 h-60 rounded-full blur-[80px] opacity-55"
            style={{ background: 'radial-gradient(circle, #D90D0D 0%, transparent 72%)' }}
          />
          <div className="pointer-events-none hidden sm:block absolute -bottom-7 -left-5 w-24 h-24 animate-float-slow opacity-85">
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

            <div className="text-center flex-1 min-w-[200px] space-y-1">
              <span className="inline-block px-3 py-0.5 rounded-full bg-[#D90D0D]/30 border border-[#FF4B4B]/50 text-[10px] sm:text-xs font-black text-white">
                📝 بنك حلول وإجابات الكويزات المعتمدة
              </span>
              <h1 className="text-xl sm:text-3xl font-black text-white tracking-tight">
                إجابات <span className="red-glow-underline">الكويزات</span>
              </h1>
              <p className="text-[11px] sm:text-xs text-[#E8D6D6]/80 font-bold">
                {filteredQuizzes.length} كويز متاح • {totalEntriesCount} سؤال بإجابته
              </p>
            </div>

            <button
              type="button"
              onClick={() => void openFloatingWindow()}
              className="touch-press px-3.5 py-2 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] hover:bg-white text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0 shadow-[0_0_16px_rgba(255,75,75,0.45)]"
              title="افتح الإجابات في نافذة عائمة تبقى ظاهرة أمامك أثناء المراجعة"
            >
              <span>🪟</span>
              <span>{pipContainer ? 'إغلاق النافذة العائمة' : 'نافذة عائمة'}</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="flex items-center justify-between gap-2 bg-[#2A0306]/85 border border-[#FF4B4B]/40 rounded-2xl p-2.5">
          <div className="min-w-0">
            <div className="text-xs font-black text-white truncate">📝 إجابات الكويزات (عرض سريع)</div>
            <div className="text-[10px] text-[#E8D6D6]/75">
              {filteredQuizzes.length} كويز • {totalEntriesCount} سؤال
            </div>
          </div>
          {!pipContainer && (
            <button
              type="button"
              onClick={onBack}
              className="px-2.5 py-1 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-[11px] font-black text-white cursor-pointer"
            >
              الموقع ←
            </button>
          )}
        </div>
      )}

      {/* Filters & Instant Smart Arabic Search */}
      <section className="red-glass-panel rounded-2xl p-3 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', '3', '2', '1'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setGradeFilter(g);
                if (g !== '3') setBranchFilter('ALL');
                setSubjectFilter('ALL');
              }}
              className={`touch-press px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-black cursor-pointer transition-all ${
                gradeFilter === g
                  ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_12px_rgba(255,75,75,0.4)]'
                  : 'bg-[#2A0306]/80 border border-[#FF4B4B]/25 text-[#E8D6D6] hover:text-white'
              }`}
            >
              {g === 'ALL' ? 'كل الصفوف' : GRADE_BADGE[g]}
            </button>
          ))}
        </div>

        {gradeFilter === '3' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#FF4B4B]/15">
            <span className="text-[11px] font-black text-[#FF4B4B] ml-1">الشعبة:</span>
            {(['ALL', 'BANKS', 'PROJECTS'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => {
                  setBranchFilter(b);
                  setSubjectFilter('ALL');
                }}
                className={`touch-press px-2.5 py-1 rounded-xl text-[11px] font-black cursor-pointer transition-all ${
                  branchFilter === b
                    ? 'bg-[#D90D0D] text-white'
                    : 'bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6]'
                }`}
              >
                {b === 'ALL'
                  ? 'كل الشعب'
                  : `${GRADE3_BRANCHES[b].icon} ${GRADE3_BRANCHES[b].title}`}
              </button>
            ))}
          </div>
        )}

        <div className={isFloatingLayout ? 'space-y-2' : 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'}>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بأي كلمة من السؤال أو الإجابة..."
            className="w-full px-3.5 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-white placeholder:text-[#E8D6D6]/40 text-xs sm:text-sm focus:outline-none focus:border-[#FF4B4B]"
          />

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-white text-xs sm:text-sm font-bold focus:outline-none focus:border-[#FF4B4B]"
          >
            <option value="ALL">كل المواد ({availableSubjects.length})</option>
            {availableSubjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Quizzes List */}
      {filteredQuizzes.length === 0 ? (
        <div className="red-glass-panel rounded-2xl p-8 text-center space-y-2">
          <span className="text-3xl block">📝</span>
          <p className="text-sm sm:text-lg font-black text-white">
            لا توجد إجابات كويزات مضافة لهذا الاختيار حالياً
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredQuizzes.map((quiz) => {
            const isExpanded = expandedIds[quiz.id] ?? true;
            const branchMeta = quiz.branch ? GRADE3_BRANCHES[quiz.branch] : null;
            const visibleEntries = normQuery
              ? (quiz.items || []).filter(
                  (e) =>
                    matchesArabicQuery(
                      `${e.question} ${e.answer} ${e.explanation || ''} ${(e.options || []).join(' ')} ${quiz.title} ${quiz.subjectTitle}`,
                      searchQuery
                    )
                )
              : quiz.items || [];

            return (
              <article key={quiz.id} className="red-glass-panel holo-border rounded-2xl overflow-hidden">
                <div className="p-3.5 sm:p-4 bg-[#2A0306]/65 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#FF4B4B]/20">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(quiz.id)}
                    className="flex-1 min-w-[180px] text-right space-y-1 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/35 border border-[#FF4B4B]/50 text-[10px] font-black text-white">
                        {GRADE_BADGE[quiz.grade]}
                      </span>
                      {branchMeta && (
                        <span className="px-2 py-0.5 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/40 text-[10px] font-black text-[#FF4B4B]">
                          {branchMeta.icon} {branchMeta.title}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[10px] font-black">
                        {quiz.subjectTitle}
                      </span>
                    </div>
                    <h2 className="text-sm sm:text-lg font-black text-white">{quiz.title}</h2>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {quiz.externalUrl && (
                      <a
                        href={quiz.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black"
                      >
                        🔗 فتح الرابط
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleExpanded(quiz.id)}
                      className="px-2.5 py-1 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/30 text-[11px] font-black text-white cursor-pointer"
                    >
                      {visibleEntries.length} سؤال {isExpanded ? '▲' : '▼'}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-3 sm:p-4 space-y-3 bg-[#0D0102]/45">
                    {visibleEntries.map((entry, idx) => (
                      <div
                        key={entry.id}
                        className="rounded-2xl bg-[#2A0306]/45 border border-[#FF4B4B]/25 p-3 sm:p-4 space-y-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] font-black text-xs flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="flex-1 space-y-2 min-w-0">
                            <h3 className="text-xs sm:text-base font-black text-white leading-relaxed whitespace-pre-wrap">
                              {entry.question}
                            </h3>

                            {entry.options && entry.options.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {entry.options.map((opt, optIdx) => {
                                  const isCorrectOpt =
                                    normalizeArabicSearch(opt) === normalizeArabicSearch(entry.answer);
                                  return (
                                    <div
                                      key={optIdx}
                                      className={`px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold border ${
                                        isCorrectOpt
                                          ? 'bg-emerald-950/75 border-emerald-400/65 text-emerald-200'
                                          : 'bg-[#0D0102]/55 border-[#FF4B4B]/15 text-[#E8D6D6]/75'
                                      }`}
                                    >
                                      {isCorrectOpt ? '✓ ' : ''}
                                      {opt}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <div className="p-2.5 sm:p-3 rounded-xl bg-emerald-950/45 border border-emerald-500/45 flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-0.5 min-w-0 flex-1">
                                <span className="block text-[10px] sm:text-[11px] font-black text-emerald-300">
                                  ✅ الإجابة الصحيحة:
                                </span>
                                <p className="text-xs sm:text-sm font-black text-white leading-relaxed whitespace-pre-wrap">
                                  {entry.answer}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopy(entry.id, entry.answer)}
                                className="px-2 py-1 rounded-lg bg-[#0D0102]/70 border border-emerald-500/35 text-[10px] font-black text-emerald-200 hover:text-white cursor-pointer shrink-0"
                              >
                                {copiedId === entry.id ? 'نُسخ ✓' : '📋 نسخ'}
                              </button>
                            </div>

                            {entry.explanation && (
                              <div className="p-2.5 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-[11px] sm:text-xs text-[#E8D6D6] leading-relaxed whitespace-pre-wrap">
                                <span className="font-black text-[#FF4B4B] ml-1">💡 التوضيح:</span>
                                {entry.explanation}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <>
      {renderQuizBody(compact)}
      {pipContainer && createPortal(renderQuizBody(true), pipContainer)}
    </>
  );
};

export default QuizAnswersView;
