import React, { useEffect, useState } from 'react';
import {
  fetchQuestionForEdit,
  QuestionEditPatch,
  QuestionReportRow,
  saveQuestionEdit,
  type EditableQuestion,
} from '../services/questionReportService';
import { IconCheck } from './registrationsShared';

const FIELD_CLASS =
  'w-full rounded-xl bg-[#2A0306]/75 border border-[#FF4B4B]/25 px-3 py-2 text-xs font-bold text-white placeholder-[#E8D6D6]/40 focus:outline-none focus:border-[#FF4B4B]/60 transition-colors';

const LABEL_CLASS = 'block text-[10px] font-black text-[#E8D6D6]/75 mb-1';

interface Props {
  /** The private dashboard link's key: it authorises the edit. */
  accessKey?: string;
  report: QuestionReportRow;
  onCancel: () => void;
  onSaved: (deletedReports: number) => void;
}

/**
 * «عدّل السؤال» inside a report card: he reads the reported question, fixes its
 * text / choices / answer right there, and saves into the same shared bank the
 * admin panel writes. No trip to the admin panel, and no hunting for the
 * question again. Saving also closes the reports about that question, which is
 * what leaves each reporter the «اتعدّل السؤال» notice on their next visit.
 */
const QuestionEditForm: React.FC<Props> = ({ accessKey, report, onCancel, onSaved }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [question, setQuestion] = useState<EditableQuestion | null>(null);
  const [text, setText] = useState('');
  const [context, setContext] = useState('');
  const [options, setOptions] = useState<string[]>([]);
  const [answer, setAnswer] = useState('');
  const [modelAnswer, setModelAnswer] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setLoadError('');
      // The bank is the source of truth: a report freezes a copy of the question
      // as it was when the student sent it, so never edit from that copy alone.
      const result = await fetchQuestionForEdit({ accessKey }, report.questionId);
      if (cancelled) return;
      if (!result.ok || !result.question) {
        setLoadError(result.error || 'تعذر تحميل السؤال من البنك');
        setLoading(false);
        return;
      }
      const q = result.question;
      setQuestion(q);
      setText(q.text || report.questionText || '');
      setContext(q.context || report.context || '');
      setOptions(q.options.length ? q.options : report.options || []);
      setAnswer(q.correctAnswer || (q.type === 'TF' ? 'true' : '0'));
      setModelAnswer(q.modelAnswer || (q.type === 'ESSAY' ? q.correctAnswer : ''));
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessKey, report.questionId]);

  const save = async () => {
    if (!question) return;
    if (!text.trim()) {
      setError('نص السؤال مش ممكن يفضل فاضي');
      return;
    }
    const patch: QuestionEditPatch = {
      questionId: report.questionId,
      text: text.trim(),
      context: context.trim(),
    };
    if (question.type === 'MCQ' && !question.hasParts) {
      if (options.length < 2 || options.some((option) => !option.trim())) {
        setError('كل الاختيارات لازم تكون مكتوبة (٢ على الأقل)');
        return;
      }
      patch.options = options.map((option) => option.trim());
      patch.correctAnswer = answer;
    } else if (question.type === 'TF' && !question.hasParts) {
      patch.correctAnswer = answer === 'false' ? 'false' : 'true';
    } else if (question.type === 'ESSAY') {
      patch.modelAnswer = modelAnswer.trim();
    }

    setSaving(true);
    setError('');
    const result = await saveQuestionEdit({ accessKey }, patch);
    setSaving(false);
    if (!result.ok) {
      setError(result.error || 'مقدرناش نحفظ التعديل');
      return;
    }
    onSaved(result.deletedReports);
  };

  return (
    <div className="rounded-xl border border-[#FF4B4B]/30 bg-[#0D0102]/70 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-black text-white">✏️ تعديل السؤال</span>
        <span className="text-[10px] font-mono text-[#E8D6D6]/50" dir="ltr">
          {report.questionId}
        </span>
      </div>

      {loading ? (
        <p className="text-[11px] text-[#E8D6D6]/70 py-3 text-center">جاري تحميل السؤال...</p>
      ) : loadError ? (
        <p className="text-[11px] font-bold text-[#FF8D8D]">{loadError}</p>
      ) : question ? (
        <>
          <div>
            <label className={LABEL_CLASS}>نص السؤال</label>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError('');
              }}
              rows={3}
              dir="rtl"
              className={`${FIELD_CLASS} leading-relaxed resize-y`}
            />
          </div>

          {(context || report.context) && (
            <div>
              <label className={LABEL_CLASS}>الحالة / السياق</label>
              <textarea
                value={context}
                onChange={(e) => setContext(e.target.value)}
                rows={2}
                dir="rtl"
                className={`${FIELD_CLASS} leading-relaxed resize-y`}
              />
            </div>
          )}

          {question.hasParts ? (
            <p className="text-[11px] font-bold text-[#E8D6D6]/75 bg-[#2A0306]/70 border border-[#FF4B4B]/20 rounded-xl px-2.5 py-2 leading-relaxed">
              السؤال ده متعدد الفروع (I / II / III)، فهنا بيتعدّل النص بس. اختيارات الفروع وإجاباتها
              بتتعدل من لوحة الإدارة.
            </p>
          ) : question.type === 'TF' ? (
            <div>
              <label className={LABEL_CLASS}>الإجابة الصح</label>
              <div className="flex items-center gap-2">
                {[
                  { value: 'true', label: 'صح' },
                  { value: 'false', label: 'خطأ' },
                ].map((choice) => (
                  <button
                    key={choice.value}
                    type="button"
                    onClick={() => setAnswer(choice.value)}
                    aria-pressed={answer === choice.value}
                    className={`touch-press flex-1 px-3 py-2 rounded-xl text-[11px] font-black border cursor-pointer transition-colors ${
                      answer === choice.value
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100'
                        : 'bg-[#2A0306]/70 border-[#FF4B4B]/25 text-[#E8D6D6]'
                    }`}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            </div>
          ) : question.type === 'ESSAY' ? (
            <div>
              <label className={LABEL_CLASS}>الإجابة النموذجية</label>
              <textarea
                value={modelAnswer}
                onChange={(e) => setModelAnswer(e.target.value)}
                rows={3}
                dir="rtl"
                className={`${FIELD_CLASS} leading-relaxed resize-y`}
              />
            </div>
          ) : (
            <div>
              <label className={LABEL_CLASS}>
                الاختيارات — دوس على الدايرة اللي جنب الإجابة الصح
              </label>
              <div className="space-y-1.5">
                {options.map((option, index) => {
                  const selected = answer === String(index);
                  return (
                    <div key={index} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAnswer(String(index))}
                        aria-pressed={selected}
                        aria-label={`الإجابة الصح: ${option || `اختيار ${index + 1}`}`}
                        className={`touch-press size-7 shrink-0 rounded-full border-2 flex items-center justify-center cursor-pointer transition-colors ${
                          selected
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                            : 'border-[#FF4B4B]/40 text-transparent'
                        }`}
                      >
                        <IconCheck className="size-3.5" />
                      </button>
                      <input
                        value={option}
                        onChange={(e) => {
                          const next = [...options];
                          next[index] = e.target.value;
                          setOptions(next);
                          setError('');
                        }}
                        dir="rtl"
                        className={FIELD_CLASS}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {error && <p className="text-[11px] font-bold text-[#FF8D8D]">{error}</p>}

          <p className="text-[10px] font-bold text-[#E8D6D6]/60 leading-relaxed">
            الحفظ بيمسح بلاغات السؤال ده، والطالب اللي بلّغ هيشوف تنبيه إن السؤال اتعدّل.
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="touch-press px-4 py-2 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black cursor-pointer border border-transparent disabled:opacity-60"
            >
              {saving ? 'بيتحفظ...' : 'حفظ التعديل'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className="touch-press px-3 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-[#E8D6D6] text-[11px] font-black cursor-pointer disabled:opacity-60"
            >
              إلغاء
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default QuestionEditForm;
