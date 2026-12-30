import React, { useEffect, useMemo, useState } from 'react';

interface MostMissedViewProps {
  onExit: () => void;
}

interface MostMissedQuestion {
  id: string;
  text: string;
  type: string;
  options: string[];
  correctAnswer: string;
  wrongCount: number;
  studentCount: number;
}

interface MostMissedSubject {
  grade: string;
  subject: string;
  wrongTotal: number;
  questionCount: number;
  topWrong: number;
  questions: MostMissedQuestion[];
}

interface MostMissedPayload {
  generatedAt: string;
  minWrong: number;
  scannedResults: number;
  truncated: boolean;
  subjects: MostMissedSubject[];
}

const SUBJECT_LABELS: Record<string, string> = {
  BUSINESS_ANALYTICS: 'تحليلات الأعمال',
  FINANCIAL_MANAGEMENT: 'مبادئ الإدارة المالية',
  MIS: 'نظم المعلومات الإدارية',
  FINANCIAL_ACCOUNTING: 'مبادئ المحاسبة الإدارية',
  ENGLISH: 'اللغة الانجليزية',
  PRODUCTION_OPERATIONS: 'إدارة الإنتاج والعمليات',
  MICROECONOMICS: 'اقتصاد جزئي',
  RISK_INSURANCE: 'التأمين وإدارة المخاطر',
  INVESTMENT_PRINCIPLES: 'مبادئ الاستثمار',
  BUSINESS_ETHICS: 'أخلاقيات الأعمال والحوكمة',
  COST_SYSTEMS: 'نظم التكاليف',
  MACROECONOMICS: 'مبادئ اقتصاد كلي',
  LOGISTICS_SCM: 'ادارة لوجيستيات وسلاسل الامداد',
  COMMERCIAL_LAW: 'قانون التجاري',
  COST_ACCOUNTING: 'محاسبة التكاليف',
  MARKETING_PRINCIPLES: 'مبادئ التسويق',
  MICRO_RETAKE: 'اقتصاد جزئي — امتحان التخلف',
  INVESTMENT_PRINCIPLES_BANKS: 'مبادئ الاستثمار (بنوك)',
};

const GRADE_LABELS: Record<string, string> = {
  '1': 'الصف الأول',
  '2': 'الصف الثاني',
  '3': 'الصف الثالث',
};

function subjectTitle(subject: string): string {
  return SUBJECT_LABELS[subject] || subject;
}

function gradeTitle(grade: string): string {
  return GRADE_LABELS[grade] || `الصف ${grade}`;
}

/** «غلطوا فيه 12 مرة من 9 طلاب» — Arabic plural forms for the counts. */
function wrongLine(wrongCount: number, studentCount: number): string {
  const times =
    wrongCount === 1 ? 'مرة واحدة' : wrongCount === 2 ? 'مرتين' : wrongCount <= 10 ? `${wrongCount} مرات` : `${wrongCount} مرة`;
  if (!studentCount) return `غلطوا فيه ${times}`;
  const students =
    studentCount === 1 ? 'طالب واحد' : studentCount === 2 ? 'طالبين' : studentCount <= 10 ? `${studentCount} طلاب` : `${studentCount} طالب`;
  return `غلطوا فيه ${times} من ${students}`;
}

const TF_OPTIONS: { value: string; label: string }[] = [
  { value: 'true', label: 'صح' },
  { value: 'false', label: 'غلط' },
];

const MostMissedView: React.FC<MostMissedViewProps> = ({ onExit }) => {
  const [data, setData] = useState<MostMissedPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch('/api/most-missed', { headers: { Accept: 'application/json' } })
      .then(async (response) => {
        if (!response.ok) throw new Error('failed');
        return (await response.json()) as MostMissedPayload;
      })
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError('تعذر تحميل الإحصائيات، جرب تحدّث الصفحة.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const subjects = data?.subjects ?? [];
  const openSubject = useMemo(
    () => subjects.find((s) => s.grade + '|' + s.subject === openKey) || null,
    [subjects, openKey]
  );

  const pick = (questionId: string, value: string) => {
    setPicked((prev) => (prev[questionId] ? prev : { ...prev, [questionId]: value }));
  };

  const totalWrong = subjects.reduce((sum, s) => sum + s.wrongTotal, 0);
  const totalQuestions = subjects.reduce((sum, s) => sum + s.questionCount, 0);

  return (
    <div
      dir="rtl"
      className="min-h-screen w-full flex flex-col items-center px-2.5 sm:px-5 py-4 sm:py-8 pb-safe text-right"
    >
      <div className="w-full max-w-3xl lg:max-w-4xl flex flex-col gap-4 sm:gap-5">
        {/* Header */}
        <section className="relative red-glass-panel holo-border rounded-2xl p-5 sm:p-7 overflow-hidden animate-pop-spring">
          <div
            className="pointer-events-none absolute -top-20 -left-20 w-60 h-60 rounded-full blur-[80px] opacity-50"
            style={{ background: 'radial-gradient(circle, #D90D0D 0%, transparent 72%)' }}
          />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D90D0D]/30 border border-[#FF4B4B]/55 text-[11px] font-black text-white">
                إحصائيات الطلبة
              </span>
              <h1 className="text-xl sm:text-3xl font-black text-white">أكتر أسئلة الناس بتغلط فيها</h1>
              <p className="text-xs sm:text-sm text-[#E8D6D6]/80 font-medium leading-relaxed">
                {openSubject
                  ? 'اختار إجابتك الأول، وبعدها تظهر الإجابة الصح وعدد اللي غلطوا في السؤال.'
                  : 'كل رقم هنا محسوب من إجابات الطلبة على المنصة. اختار مادة تشوف أصعب أسئلتها.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {openSubject ? (
                <button
                  type="button"
                  onClick={() => setOpenKey(null)}
                  className="touch-press px-4 py-2.5 rounded-2xl bg-[#2A0306]/90 hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white text-xs sm:text-sm font-black cursor-pointer transition-colors"
                >
                  ← المواد
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onExit}
                  className="touch-press px-4 py-2.5 rounded-2xl bg-[#2A0306]/90 hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white text-xs sm:text-sm font-black cursor-pointer transition-colors"
                >
                  ← الرئيسية
                </button>
              )}
            </div>
          </div>
        </section>

        {loading && (
          <div className="bg-[#2A0306]/45 border border-[#FF4B4B]/20 rounded-2xl py-12 text-center">
            <p className="text-sm font-black text-white">جاري تحميل الإحصائيات...</p>
          </div>
        )}

        {!loading && error && (
          <div className="bg-[#2A0306]/45 border border-[#FF4B4B]/25 rounded-2xl py-10 px-4 text-center space-y-2">
            <p className="text-sm font-black text-white">{error}</p>
          </div>
        )}

        {!loading && !error && subjects.length === 0 && (
          <div className="bg-[#2A0306]/45 border border-[#FF4B4B]/20 rounded-2xl py-10 px-4 text-center space-y-2">
            <p className="text-sm font-black text-white">لسه مفيش بيانات كفاية</p>
            <p className="text-xs text-[#E8D6D6]/75">
              لما الطلبة يخلصوا امتحانات أكتر، الأسئلة اللي بيتغلطوا فيها هتظهر هنا.
            </p>
          </div>
        )}

        {/* Subjects list */}
        {!loading && !error && !openSubject && subjects.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-[#160305]/85 border border-white/[0.09] rounded-2xl px-3.5 py-2.5">
                <div className="text-[10px] font-bold text-[#D9C2C2]">إجمالي الغلطات</div>
                <div className="text-lg font-black text-white tabular-nums">{totalWrong}</div>
              </div>
              <div className="bg-[#160305]/85 border border-white/[0.09] rounded-2xl px-3.5 py-2.5">
                <div className="text-[10px] font-bold text-[#D9C2C2]">أسئلة متكررة الغلط</div>
                <div className="text-lg font-black text-[#FF4B4B] tabular-nums">{totalQuestions}</div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {subjects.map((item) => (
                <button
                  key={item.grade + '|' + item.subject}
                  type="button"
                  onClick={() => setOpenKey(item.grade + '|' + item.subject)}
                  className="touch-press w-full text-right rounded-2xl glass-card holo-border glass-card-hover p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm sm:text-base font-black text-white truncate">
                        {subjectTitle(item.subject)}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#D90D0D]/25 border border-[#FF4B4B]/40 text-[10px] font-black text-white shrink-0">
                        {gradeTitle(item.grade)}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-[#E8D6D6]/80 font-medium">
                      {item.wrongTotal} غلطة في {item.questionCount} سؤال متكرر الغلط
                    </p>
                  </div>
                  <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] font-black flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(255,75,75,0.45)]">
                    ←
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {/* Questions of one subject */}
        {!loading && !error && openSubject && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base sm:text-lg font-black text-white">{subjectTitle(openSubject.subject)}</span>
              <span className="px-2 py-0.5 rounded-full bg-[#D90D0D]/25 border border-[#FF4B4B]/40 text-[10px] font-black text-white">
                {gradeTitle(openSubject.grade)}
              </span>
              <span className="text-[11px] text-[#E8D6D6]/70 font-bold">
                أعلى {openSubject.questions.length} سؤال
              </span>
            </div>

            {openSubject.questions.map((question, index) => {
              const chosen = picked[question.id];
              const answered = typeof chosen === 'string';
              const isTF = question.type === 'TF';
              const options = isTF
                ? TF_OPTIONS.map((o) => ({ value: o.value, label: o.label }))
                : question.options.map((label, i) => ({ value: String(i), label }));
              const correctValue = question.correctAnswer;
              return (
                <section
                  key={question.id}
                  className="rounded-2xl bg-[#160305]/85 border border-white/[0.09] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 w-6 h-6 rounded-lg bg-[#D90D0D]/25 border border-[#FF4B4B]/45 text-[11px] font-black text-white flex items-center justify-center shrink-0 tabular-nums">
                      {index + 1}
                    </span>
                    <p className="text-sm sm:text-[15px] font-bold text-white leading-relaxed whitespace-pre-line">
                      {question.text}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {options.map((option) => {
                      const isCorrect = option.value === correctValue;
                      const isChosen = option.value === chosen;
                      const tone = !answered
                        ? 'bg-[#2A0306]/70 border-[#FF4B4B]/25 text-[#E8D6D6] hover:border-[#FF4B4B]/60 hover:text-white'
                        : isCorrect
                          ? 'bg-emerald-950/70 border-emerald-400/60 text-emerald-200'
                          : isChosen
                            ? 'bg-[#D90D0D]/35 border-[#FF4B4B]/70 text-white'
                            : 'bg-[#1D0407]/70 border-white/[0.06] text-[#E8D6D6]/55';
                      return (
                        <button
                          key={option.value}
                          type="button"
                          disabled={answered}
                          onClick={() => pick(question.id, option.value)}
                          className={`touch-press text-right px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-colors ${tone} ${
                            answered ? 'cursor-default' : 'cursor-pointer'
                          }`}
                        >
                          <span className="flex items-start justify-between gap-2">
                            <span className="leading-relaxed">{option.label}</span>
                            {answered && isCorrect && <span className="shrink-0 font-black">✓ الصح</span>}
                            {answered && isChosen && !isCorrect && <span className="shrink-0 font-black">✕</span>}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {answered && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="px-3 py-1 rounded-full bg-[#D90D0D]/25 border border-[#FF4B4B]/45 text-[11px] font-black text-white tabular-nums">
                        {wrongLine(question.wrongCount, question.studentCount)}
                      </span>
                      <span
                        className={`px-3 py-1 rounded-full text-[11px] font-black border tabular-nums ${
                          chosen === correctValue
                            ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-300'
                            : 'bg-[#2A0306]/80 border-[#FF4B4B]/40 text-[#FF8B8B]'
                        }`}
                      >
                        {chosen === correctValue ? 'إجابتك صح ✓' : 'إجابتك غلط ✕'}
                      </span>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}

        <p className="text-[10px] text-[#E8D6D6]/45 text-center leading-relaxed">
          الأرقام مجمعة من نتائج الامتحانات على المنصة، بدون أي بيانات شخصية للطلبة.
        </p>
      </div>
    </div>
  );
};

export default MostMissedView;
