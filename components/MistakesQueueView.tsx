import React, { useMemo, useState } from 'react';
import { AdaptiveMistakeState, Question, QuestionType } from '../types';
import { hasParts, QuestionPartsReadOnly } from './QuestionParts';
import {
  formatRemainingMistakesLabel,
  getActiveMistakes,
  getMasteredMistakesCount,
  getSubjectScopeKey,
  getTopMistakes,
  normalizeAdaptiveState,
} from '../services/adaptiveMistakesService';

interface MistakesQueueViewProps {
  adaptiveState?: AdaptiveMistakeState | null;
  onBack: () => void;
  onStartExam: () => void;
  /** Start an exam made only of these questions. */
  onPracticeMistakes?: (questions: Question[]) => void;
  /** Fallback source for questions saved before options were stored. */
  questionBank?: Question[];
}

const TYPE_AR: Record<QuestionType, string> = {
  MCQ: 'اختيار من متعدد',
  TF: 'صح وغلط',
  ESSAY: 'مقالي',
};

function formatCooldownText(examsLeft: number): string {
  if (examsLeft <= 0) return 'جاهز في الامتحان الجاي';
  if (examsLeft === 1) return 'هيرجع في الامتحان اللي بعد الجاي';
  if (examsLeft === 2) return 'هيرجع بعد امتحانين';
  return `هيرجع بعد ${examsLeft} امتحانات`;
}

function answerText(question: { type: QuestionType; options?: string[]; correctAnswer?: string; modelAnswer?: string }, value?: string): string {
  if (value === undefined || value === null || value === '') return '';
  if (question.type === 'TF') return value === 'true' ? 'صح' : 'غلط';
  if (question.type === 'MCQ') {
    const idx = Number(value);
    if (Number.isFinite(idx) && question.options && question.options[idx] !== undefined) {
      return question.options[idx];
    }
    return value;
  }
  return question.modelAnswer || value;
}

const MistakesQueueView: React.FC<MistakesQueueViewProps> = ({
  adaptiveState,
  onBack,
  onStartExam,
  onPracticeMistakes,
  questionBank,
}) => {
  const state = useMemo(() => normalizeAdaptiveState(adaptiveState), [adaptiveState]);
  const activeItems = useMemo(() => getActiveMistakes(state), [state]);
  const topItems = useMemo(() => getTopMistakes(state, 10), [state]);
  const masteredCount = useMemo(() => getMasteredMistakesCount(state), [state]);
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [tab, setTab] = useState<'all' | 'top'>('all');

  // Older saved mistakes may not carry options/answer; fill them from the bank.
  const bankById = useMemo(() => {
    const map = new Map<string, Question>();
    for (const q of questionBank || []) {
      if (q && q.id) map.set(q.id, q);
    }
    return map;
  }, [questionBank]);

  const subjects = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const item of activeItems) {
      const key = item.subjectTitle || (item.subject ? String(item.subject) : `الصف ${item.grade}`);
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { key, label: key, count: 1 });
    }
    return Array.from(map.values());
  }, [activeItems]);

  const sourceItems = tab === 'top' ? topItems : activeItems;

  const filteredItems = useMemo(() => {
    if (subjectFilter === 'ALL') return sourceItems;
    return sourceItems.filter((item) => {
      const key = item.subjectTitle || (item.subject ? String(item.subject) : `الصف ${item.grade}`);
      return key === subjectFilter;
    });
  }, [sourceItems, subjectFilter]);

  const remainingLabel = formatRemainingMistakesLabel(activeItems.length);

  const practiceItems = (items: typeof filteredItems) => {
    if (!onPracticeMistakes) return;
    const questions: Question[] = items
      .map((item) => {
        const fromBank = bankById.get(item.questionId);
        return {
          id: item.questionId,
          text: item.text,
          type: item.type,
          subject: item.subject ?? fromBank?.subject,
          options: item.options && item.options.length ? item.options : fromBank?.options,
          parts: fromBank?.parts,
          correctAnswer: item.correctAnswer ?? fromBank?.correctAnswer ?? '',
          context: fromBank?.context,
          media: fromBank?.media,
        } as Question;
      })
      .filter((q) => q.type === 'ESSAY' || (q.correctAnswer !== '' && (q.type !== 'MCQ' || (q.options || []).length > 0 || hasParts(q))));
    if (questions.length === 0) {
      alert('مش قادرين نجهز الأسئلة دي للمراجعة دلوقتي. جرّب امتحان جديد.');
      return;
    }
    onPracticeMistakes(questions);
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5 sm:gap-6 py-2 sm:py-4 px-1 sm:px-2 pb-safe text-right">
      {/* Header */}
      <section className="relative red-glass-panel holo-border rounded-2xl p-5 sm:p-7 overflow-hidden animate-pop-spring">
        <div
          className="pointer-events-none absolute -top-20 -right-20 w-60 h-60 rounded-full blur-[80px] opacity-50"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, transparent 72%)' }}
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-[#D90D0D]/30 border border-[#FF4B4B]/55 text-xs font-black text-white">
                {remainingLabel}
              </span>
              {masteredCount > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-950/70 border border-emerald-400/45 text-[11px] font-black text-emerald-300">
                  قفلت {masteredCount} ✓
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-3xl font-black text-white">أخطائي</h1>
            <p className="text-xs sm:text-sm text-[#E8D6D6]/80 font-medium leading-relaxed">
              كل سؤال غلطت فيه محفوظ هنا باختياراته والإجابة الصح، تراجعه قبل الامتحان. وفي كل امتحان جديد
              بيجيلك حتى 30% منه من أخطائك، والسؤال بيتقفل لما تجاوبه صح مرتين ورا بعض.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onStartExam}
              className="touch-press main-cta-btn shine-sweep px-4 py-2.5 text-xs sm:text-sm font-black cursor-pointer"
            >
              ابدأ امتحان جديد ←
            </button>
            <button
              type="button"
              onClick={onBack}
              className="touch-press px-4 py-2.5 rounded-2xl bg-[#2A0306]/90 hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white text-xs sm:text-sm font-black cursor-pointer transition-colors"
            >
              ← الرئيسية
            </button>
          </div>
        </div>
      </section>

      {/* Tabs + practice */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`touch-press px-3.5 py-2 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
              tab === 'all'
                ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                : 'bg-[#2A0306]/70 text-[#E8D6D6] border-[#FF4B4B]/25 hover:text-white'
            }`}
          >
            كل أخطائي ({activeItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('top')}
            className={`touch-press px-3.5 py-2 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
              tab === 'top'
                ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                : 'bg-[#2A0306]/70 text-[#E8D6D6] border-[#FF4B4B]/25 hover:text-white'
            }`}
          >
            الأكثر غلطًا (10)
          </button>
        </div>
        {onPracticeMistakes && filteredItems.length > 0 && (
          <button
            type="button"
            onClick={() => practiceItems(filteredItems)}
            className="touch-press px-4 py-2 rounded-xl bg-[#2A0306]/90 hover:bg-[#6E0508] border border-[#FF4B4B]/40 text-white text-xs font-black cursor-pointer transition-colors"
          >
            راجعهم في امتحان ({filteredItems.length}) ←
          </button>
        )}
      </div>

      {/* Subject Filter */}
      {subjects.length > 1 && (
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSubjectFilter('ALL')}
            className={`touch-press px-3.5 py-2 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
              subjectFilter === 'ALL'
                ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                : 'bg-[#2A0306]/70 text-[#E8D6D6] border-[#FF4B4B]/25 hover:text-white'
            }`}
          >
            الكل ({activeItems.length})
          </button>
          {subjects.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setSubjectFilter(s.key)}
              className={`touch-press px-3.5 py-2 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
                subjectFilter === s.key
                  ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                  : 'bg-[#2A0306]/70 text-[#E8D6D6] border-[#FF4B4B]/25 hover:text-white'
              }`}
            >
              {s.label} ({s.count})
            </button>
          ))}
        </div>
      )}

      {/* List */}
      {filteredItems.length === 0 ? (
        <div className="red-glass-panel rounded-2xl p-8 sm:p-10 text-center space-y-3">
          <div className="text-3xl">🎉</div>
          <h2 className="text-lg sm:text-xl font-black text-white">
            {tab === 'top' ? 'مفيش أخطاء متكررة' : 'مفيش أسئلة معلقة دلوقتي'}
          </h2>
          <p className="text-xs sm:text-sm text-[#E8D6D6]/75 max-w-md mx-auto leading-relaxed">
            أي سؤال تغلط فيه في الامتحانات الجاية هيتجمع هنا تلقائياً باختياراته والإجابة الصح لحد ما تجاوبه
            صح مرتين ورا بعض.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item, idx) => {
            const fromBank = bankById.get(item.questionId);
            const options = item.options && item.options.length ? item.options : fromBank?.options;
            const correctAnswer = item.correctAnswer ?? fromBank?.correctAnswer;
            const lastAnswer = item.lastAnswer;
            const scopeKey = getSubjectScopeKey(item.grade, item.subject);
            const currentSubjectExams = state.examCountsBySubject[scopeKey] || 0;
            const upcomingExamNumber = currentSubjectExams + 1;
            const examsUntilDue = Math.max(0, item.dueAtExam - upcomingExamNumber);
            const subjectLabel =
              item.subjectTitle || (item.subject ? String(item.subject) : `الصف ${item.grade}`);
            const correctText = answerText({ type: item.type, options, correctAnswer }, correctAnswer);
            const lastText = item.lastAnswer ? answerText({ type: item.type, options, correctAnswer }, lastAnswer) : '';

            return (
              <article
                key={item.questionId}
                className="red-glass-panel rounded-2xl p-4 sm:p-5 border border-[#FF4B4B]/25 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-lg bg-[#0D0102]/70 border border-[#FF4B4B]/30 text-[11px] font-black text-[#FF8D8D] tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/25 text-[11px] font-bold text-[#E8D6D6]">
                      {subjectLabel}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-[10px] font-bold text-[#E8D6D6]/85">
                      {TYPE_AR[item.type] || item.type}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                        item.consecutiveCorrect === 1
                          ? 'bg-emerald-950/70 border-emerald-400/45 text-emerald-300'
                          : 'bg-amber-950/60 border-amber-400/40 text-amber-300'
                      }`}
                    >
                      صح {item.consecutiveCorrect}/2
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        examsUntilDue === 0
                          ? 'bg-[#D90D0D]/25 border-[#FF4B4B]/45 text-white'
                          : 'bg-[#0D0102]/65 border-white/15 text-[#E8D6D6]/80'
                      }`}
                    >
                      {formatCooldownText(examsUntilDue)}
                    </span>
                  </div>
                </div>

                <p className="text-sm sm:text-base font-bold text-white leading-relaxed whitespace-pre-wrap">
                  {item.text || fromBank?.context}
                </p>

                {item.type === 'MCQ' && fromBank && hasParts(fromBank) && (
                  <QuestionPartsReadOnly question={fromBank} answer={lastAnswer} showKey compact />
                )}

                {item.type === 'MCQ' && !(fromBank && hasParts(fromBank)) && options && options.length > 0 && (
                  <ul className="grid gap-1.5">
                    {options.map((opt, i) => {
                      const isCorrect = correctAnswer !== undefined && String(i) === String(correctAnswer);
                      const wasPicked = lastAnswer !== undefined && String(i) === String(lastAnswer);
                      return (
                        <li
                          key={i}
                          className={`flex items-start gap-2 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold border ${
                            isCorrect
                              ? 'bg-emerald-950/60 border-emerald-400/45 text-emerald-200'
                              : wasPicked
                                ? 'bg-[#D90D0D]/20 border-[#FF4B4B]/45 text-white'
                                : 'bg-[#0D0102]/60 border-white/10 text-[#E8D6D6]/85'
                          }`}
                        >
                          <span className="shrink-0">{isCorrect ? '✓' : wasPicked ? '✕' : `${i + 1}.`}</span>
                          <span>{opt}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {item.type !== 'MCQ' && correctText && (
                  <p className="rounded-xl px-3 py-2 text-xs sm:text-sm font-black bg-emerald-950/60 border border-emerald-400/45 text-emerald-200">
                    ✓ الإجابة الصح: {correctText}
                  </p>
                )}

                {lastText && item.type === 'TF' && (
                  <p className="rounded-xl px-3 py-2 text-xs sm:text-sm font-bold bg-[#0D0102]/60 border border-[#FF4B4B]/30 text-[#FF8D8D]">
                    إجابتك السابقة: {lastText}
                  </p>
                )}

                <div className="flex items-center justify-between text-[11px] text-[#E8D6D6]/70 font-bold pt-1 border-t border-white/[0.06]">
                  <span>عدد مرات الخطأ: {item.wrongCount}</span>
                  <span>
                    {item.consecutiveCorrect === 1
                      ? 'باقي إجابة صح واحدة لتقفيله ✓'
                      : 'يحتاج إجابتين صح متتاليتين'}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MistakesQueueView;
