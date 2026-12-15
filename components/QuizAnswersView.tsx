import React, { useMemo, useState } from 'react';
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
}

const INSTITUTE_EXAMS_URL = 'https://institute.agamyinst.com/student/en/electronic-exams';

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
}) => {
  const [gradeFilter, setGradeFilter] = useState<Grade | 'ALL'>(initialGrade || 'ALL');
  const [branchFilter, setBranchFilter] = useState<Grade3Branch | 'ALL'>(
    initialGrade === '3' && initialBranch ? initialBranch : 'ALL'
  );
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubjectTitle || 'ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showInstituteWindow, setShowInstituteWindow] = useState(false);

  const openInstitutePopup = () => {
    window.open(
      INSTITUTE_EXAMS_URL,
      'AgamyInstituteExams',
      'width=960,height=720,resizable=yes,scrollbars=yes'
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
  }, [quizzes, gradeFilter, branchFilter, subjectFilter, normQuery, searchQuery]);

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

  return (
    <div
      className={`w-full mx-auto flex flex-col gap-5 sm:gap-6 py-2 sm:py-4 px-1 sm:px-2 pb-safe text-right ${
        showInstituteWindow ? 'max-w-7xl' : 'max-w-4xl'
      }`}
      dir="rtl"
    >
      {/* Hero Banner */}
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowInstituteWindow((v) => !v)}
              className="touch-press px-3.5 py-2 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] hover:bg-white text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer shadow-[0_0_16px_rgba(255,75,75,0.45)]"
            >
              <span>🏛️</span>
              <span>{showInstituteWindow ? 'إخفاء نافذة المعهد' : 'فتح بوابة المعهد'}</span>
            </button>
            <button
              type="button"
              onClick={openInstitutePopup}
              className="touch-press px-3 py-2 rounded-2xl bg-[#2A0306]/90 hover:bg-[#D90D0D] border border-[#FF4B4B]/40 text-white text-xs font-black flex items-center gap-1 cursor-pointer transition-colors"
              title="فتح بوابة اختبارات المعهد في نافذة مستقلة"
            >
              <span>↗️</span>
              <span className="hidden sm:inline">نافذة مستقلة</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Layout: Split Screen when Institute Window is open */}
      <div
        className={
          showInstituteWindow
            ? 'grid grid-cols-1 md:grid-cols-12 gap-4 items-start'
            : 'flex flex-col gap-5 sm:gap-6'
        }
      >
        {/* Embedded Institute Exam Portal Window */}
        {showInstituteWindow && (
          <section className="md:col-span-7 red-glass-panel holo-border rounded-2xl overflow-hidden flex flex-col">
            <div className="p-3 sm:p-4 bg-[#2A0306]/90 border-b border-[#FF4B4B]/25 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-black text-white truncate">
                  🏛️ بوابة اختبارات Agamy Higher Institute
                </h2>
                <p className="text-[10px] sm:text-[11px] text-[#E8D6D6]/75 truncate" dir="ltr">
                  {INSTITUTE_EXAMS_URL}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={openInstitutePopup}
                  className="px-2.5 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black cursor-pointer"
                >
                  ↗️ نافذة مستقلة
                </button>
                <a
                  href={INSTITUTE_EXAMS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-white text-[11px] font-black"
                >
                  تبويب جديد
                </a>
                <button
                  type="button"
                  onClick={() => setShowInstituteWindow(false)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
                  title="إغلاق النافذة"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="bg-white w-full h-[65vh] sm:h-[74vh]">
              <iframe
                src={INSTITUTE_EXAMS_URL}
                title="بوابة اختبارات المعهد"
                className="w-full h-full border-0"
                allow="fullscreen"
              />
            </div>

            <div className="px-3.5 py-2.5 bg-[#0D0102]/90 border-t border-[#FF4B4B]/20 text-[11px] text-[#E8D6D6]/85 flex flex-wrap items-center justify-between gap-2">
              <span>
                ✦ لو طلب المتصفح تسجيل الدخول مرة أخرى أو منع الكوكيز داخل الإطار، استخدم زر <strong>«نافذة مستقلة»</strong> بالأعلى.
              </span>
            </div>
          </section>
        )}

        {/* Quiz Answers Column */}
        <div className={showInstituteWindow ? 'md:col-span-5 flex flex-col gap-4' : 'flex flex-col gap-5 sm:gap-6'}>

      {/* Filters & Instant Smart Arabic Search */}
      <section className="red-glass-panel rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {(['ALL', '3', '2', '1'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setGradeFilter(g);
                if (g !== '3') setBranchFilter('ALL');
                setSubjectFilter('ALL');
              }}
              className={`touch-press px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all ${
                gradeFilter === g
                  ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_14px_rgba(255,75,75,0.4)]'
                  : 'bg-[#2A0306]/80 border border-[#FF4B4B]/25 text-[#E8D6D6] hover:text-white'
              }`}
            >
              {g === 'ALL' ? 'كل الصفوف' : GRADE_BADGE[g]}
            </button>
          ))}
        </div>

        {gradeFilter === '3' && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-1 border-t border-[#FF4B4B]/15">
            <span className="text-[11px] font-black text-[#FF4B4B] ml-1">الشعبة:</span>
            {(['ALL', 'BANKS', 'PROJECTS'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => {
                  setBranchFilter(b);
                  setSubjectFilter('ALL');
                }}
                className={`touch-press px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all ${
                  branchFilter === b
                    ? 'bg-[#D90D0D] text-white shadow-[0_0_14px_rgba(217,13,13,0.45)]'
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث داخل أي سؤال أو إجابة أو اسم كويز..."
            className="w-full px-4 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-white placeholder:text-[#E8D6D6]/40 text-xs sm:text-sm focus:outline-none focus:border-[#FF4B4B]"
          />

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-white text-xs sm:text-sm font-bold focus:outline-none focus:border-[#FF4B4B]"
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
        <div className="red-glass-panel rounded-2xl p-10 text-center space-y-2.5">
          <span className="text-4xl block">📝</span>
          <p className="text-base sm:text-xl font-black text-white">
            لا توجد إجابات كويزات مضافة لهذا الاختيار حالياً
          </p>
          <p className="text-xs sm:text-sm text-[#E8D6D6]/75 max-w-md mx-auto">
            يتم نشر أسئلة وإجابات الكويزات هنا فور إضافتها من الإدارة لتكون مرجعاً سريعاً لك.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredQuizzes.map((quiz) => {
            const isExpanded = expandedIds[quiz.id] ?? true;
            const branchMeta = quiz.branch ? GRADE3_BRANCHES[quiz.branch] : null;
            const visibleEntries = normQuery
              ? (quiz.items || []).filter((e) =>
                  matchesArabicQuery(
                    `${e.question} ${e.answer} ${e.explanation || ''} ${(e.options || []).join(' ')} ${quiz.title} ${quiz.subjectTitle}`,
                    searchQuery
                  )
                )
              : quiz.items || [];

            return (
              <article key={quiz.id} className="red-glass-panel holo-border rounded-2xl overflow-hidden">
                <div className="p-4 sm:p-5 bg-[#2A0306]/65 flex flex-wrap items-center justify-between gap-3 border-b border-[#FF4B4B]/20">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(quiz.id)}
                    className="flex-1 min-w-[180px] text-right space-y-1.5 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#D90D0D]/35 border border-[#FF4B4B]/50 text-[10px] font-black text-white">
                        {GRADE_BADGE[quiz.grade]}
                      </span>
                      {branchMeta && (
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/40 text-[10px] font-black text-[#FF4B4B]">
                          {branchMeta.icon} {branchMeta.title}
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[10px] font-black">
                        {quiz.subjectTitle}
                      </span>
                    </div>
                    <h2 className="text-base sm:text-xl font-black text-white">{quiz.title}</h2>
                    {quiz.description && (
                      <p className="text-xs text-[#E8D6D6]/80">{quiz.description}</p>
                    )}
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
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
                      className="px-2.5 py-1 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 text-xs font-black text-white cursor-pointer"
                    >
                      {visibleEntries.length} سؤال {isExpanded ? '▲' : '▼'}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-3.5 sm:p-5 space-y-3.5 bg-[#0D0102]/45">
                    {visibleEntries.length === 0 ? (
                      <p className="text-xs text-[#E8D6D6]/60 text-center py-4">
                        لا توجد أسئلة داخل هذا الكويز بعد.
                      </p>
                    ) : (
                      visibleEntries.map((entry, idx) => (
                        <div
                          key={entry.id}
                          className="rounded-2xl bg-[#2A0306]/45 border border-[#FF4B4B]/25 p-4 space-y-3"
                        >
                          <div className="flex items-start gap-3">
                            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] font-black text-xs sm:text-sm flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="flex-1 space-y-2.5 min-w-0">
                              <h3 className="text-sm sm:text-base font-black text-white leading-relaxed whitespace-pre-wrap">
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
                                        className={`px-3 py-2 rounded-xl text-xs font-bold border ${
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

                              <div className="p-3 sm:p-3.5 rounded-xl bg-emerald-950/45 border border-emerald-500/45 flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-0.5 min-w-0 flex-1">
                                  <span className="block text-[11px] font-black text-emerald-300">
                                    ✅ الإجابة الصحيحة:
                                  </span>
                                  <p className="text-xs sm:text-sm font-black text-white leading-relaxed whitespace-pre-wrap">
                                    {entry.answer}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleCopy(entry.id, entry.answer)}
                                  className="px-2.5 py-1 rounded-lg bg-[#0D0102]/70 border border-emerald-500/35 text-[10px] font-black text-emerald-200 hover:text-white cursor-pointer shrink-0"
                                >
                                  {copiedId === entry.id ? 'تم النسخ ✓' : '📋 نسخ'}
                                </button>
                              </div>

                              {entry.explanation && (
                                <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-xs text-[#E8D6D6] leading-relaxed whitespace-pre-wrap">
                                  <span className="font-black text-[#FF4B4B] ml-1">💡 التوضيح:</span>
                                  {entry.explanation}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
        </div>
      </div>
    </div>
  );
};

export default QuizAnswersView;
