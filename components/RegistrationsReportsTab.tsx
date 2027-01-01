import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteQuestionReport,
  fetchQuestionReports,
  QuestionReportRow,
  reportReasonLabel,
  setQuestionReportsReviewed,
} from '../services/questionReportService';
import QuestionEditForm from './QuestionEditForm';
import {
  fmtDate,
  formatRelativeAr,
  IconPencil,
  IconRefresh,
  IconTrash,
} from './registrationsShared';

interface Props {
  /** The private dashboard link's key: it authorises the reports tools. */
  accessKey?: string;
  /** Lets the tab bar badge show how many reports are still open. */
  onOpenCountChange?: (open: number) => void;
}

const GRADE_LABELS: Record<string, string> = {
  '1': 'الصف الأول',
  '2': 'الصف الثاني 25/26',
  '3': 'الصف الثالث',
};

/**
 * «بلاغات الأسئلة» on the private dashboard link: every report a student sends
 * from «السؤال ده غلط؟», split into the ones he has already looked at
 * («اتُراجع») and the ones still open («لسه»), with the mark saved in Supabase.
 */
const RegistrationsReportsTab: React.FC<Props> = ({ accessKey, onOpenCountChange }) => {
  const [reports, setReports] = useState<QuestionReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showReviewed, setShowReviewed] = useState(true);
  /** The report whose question is open in the in-place editor. */
  const [editReportId, setEditReportId] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((current) => (current === msg ? null : current)), 3200);
  };

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError('');
      const result = await fetchQuestionReports({ accessKey });
      if (result.ok) {
        setReports(result.reports);
      } else {
        setError(result.error || 'تعذر تحميل البلاغات');
      }
      setLoading(false);
    },
    [accessKey]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const openReports = useMemo(() => reports.filter((r) => !r.reviewed), [reports]);
  const reviewedReports = useMemo(() => reports.filter((r) => r.reviewed), [reports]);

  useEffect(() => {
    onOpenCountChange?.(openReports.length);
  }, [openReports.length, onOpenCountChange]);

  const toggleReviewed = async (report: QuestionReportRow) => {
    const reportId = report.reportId || '';
    if (!reportId) {
      flash('البلاغ ده مش متسجل بمفتاح — حدّث الصفحة وجرّب تاني');
      return;
    }
    const nextReviewed = !report.reviewed;
    setBusyId(reportId);
    // Optimistic: the card moves to the other section right away.
    setReports((prev) =>
      prev.map((item) => (item.reportId === reportId ? { ...item, reviewed: nextReviewed } : item))
    );
    const result = await setQuestionReportsReviewed({ accessKey }, [reportId], nextReviewed);
    setBusyId(null);
    if (!result.ok) {
      setReports((prev) =>
        prev.map((item) => (item.reportId === reportId ? { ...item, reviewed: !nextReviewed } : item))
      );
      flash('مقدرناش نحفظ العلامة — جرّب تاني');
      return;
    }
    flash(nextReviewed ? 'اتعلم كـ «اتُراجع» ✅' : 'رجع لـ «لسه»');
  };

  const removeReport = async (report: QuestionReportRow) => {
    const reportId = report.reportId || '';
    if (!reportId) {
      flash('البلاغ ده مش متسجل بمفتاح — حدّث الصفحة وجرّب تاني');
      return;
    }
    setBusyId(reportId);
    const result = await deleteQuestionReport({ accessKey }, reportId);
    setBusyId(null);
    setConfirmId(null);
    if (!result.ok) {
      flash('مقدرناش نمسح البلاغ — جرّب تاني');
      return;
    }
    setReports((prev) => prev.filter((item) => item.reportId !== reportId));
    flash('اتمسح البلاغ 🗑️');
  };

  const handleQuestionSaved = (deletedReports: number) => {
    setEditReportId(null);
    flash(
      deletedReports > 0
        ? `اتحفظ التعديل ✅ — واتشال ${deletedReports} بلاغ عنه، والطالب هيتشوف تنبيه إن السؤال اتعدّل`
        : 'اتحفظ التعديل في بنك الأسئلة ✅'
    );
    void load(true);
  };

  const renderCard = (report: QuestionReportRow) => {
    const reportId = report.reportId || '';
    const busy = busyId === reportId;
    const questionLine = (report.questionText || report.context || '').trim();
    return (
      <article
        key={reportId || `${report.studentName}-${report.updatedAt}`}
        className={`red-glass-panel rounded-2xl p-3.5 space-y-2.5 border ${
          report.reviewed ? 'border-emerald-400/25' : 'border-[#FF4B4B]/20'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-lg bg-[#0D0102]/80 border border-[#FF4B4B]/30 text-[10px] font-black text-[#E8D6D6]">
            {reportReasonLabel(report.reason)}
          </span>
          <span
            className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
              report.source === 'results'
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                : 'bg-[#2A0306]/80 border-[#FF4B4B]/25 text-[#E8D6D6]/80'
            }`}
          >
            {report.source === 'results' ? 'من صفحة النتيجة' : 'أثناء الامتحان'}
          </span>
          {report.subjectTitle && (
            <span className="text-[11px] font-black text-white">{report.subjectTitle}</span>
          )}
          {report.grade && (
            <span className="text-[10px] font-bold text-[#E8D6D6]/70">
              {GRADE_LABELS[report.grade] || ''}
            </span>
          )}
          <span className="text-[10px] font-mono text-[#E8D6D6]/50" dir="ltr">
            {report.questionId}
          </span>
          <span className="ms-auto text-[10px] font-bold text-[#E8D6D6]/60" title={fmtDate(report.updatedAt)}>
            {formatRelativeAr(report.updatedAt)}
          </span>
        </div>

        <p className="text-xs sm:text-sm font-bold text-white leading-relaxed line-clamp-4">
          {questionLine || '—'}
        </p>

        {report.note && (
          <p className="text-[11px] text-[#F4E6E6] whitespace-pre-wrap bg-[#0D0102]/60 border border-[#FF4B4B]/15 rounded-xl px-2.5 py-1.5">
            «{report.note}»
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#E8D6D6]/85 border-t border-[#FF4B4B]/15 pt-2">
          <span className="font-black text-white">{report.studentName}</span>
          <span className="text-[#E8D6D6]/60">لجنة {report.studentCommittee}</span>
          {Number(report.reportCount) > 1 && (
            <span className="px-1.5 py-0.5 rounded bg-[#D90D0D]/30 border border-[#FF4B4B]/30 text-[10px] font-black text-white">
              {report.reportCount} مرة
            </span>
          )}
          <span className="ms-auto flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmId(null);
                setEditReportId((current) => (current === reportId ? null : reportId));
              }}
              className={`touch-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black cursor-pointer border transition-colors disabled:opacity-60 ${
                editReportId === reportId
                  ? 'bg-[#FF4B4B] border-[#FF4B4B] text-white'
                  : 'bg-[#2A0306]/80 border-[#FF4B4B]/35 text-[#F4F0F0]'
              }`}
              title="عدّل السؤال ده من هنا"
            >
              <IconPencil className="size-3.5" />
              {editReportId === reportId ? 'قفل التعديل' : 'عدّل السؤال'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void toggleReviewed(report)}
              className={`touch-press px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer border transition-colors disabled:opacity-60 ${
                report.reviewed
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-[#F4F0F0] border-transparent text-[#8A0A0A]'
              }`}
            >
              {report.reviewed ? '✅ اتُراجع' : 'اتُراجع؟'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (confirmId === reportId) {
                  void removeReport(report);
                  return;
                }
                setConfirmId(reportId);
              }}
              className={`touch-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black cursor-pointer border transition-colors disabled:opacity-60 ${
                confirmId === reportId
                  ? 'bg-[#D90D0D] border-[#FF4B4B] text-white'
                  : 'bg-[#0D0102] border-[#FF4B4B]/40 text-[#E8D6D6]'
              }`}
              title="امسح البلاغ ده"
            >
              <IconTrash className="size-3.5" />
              {confirmId === reportId ? 'تأكيد المسح؟' : ''}
            </button>
          </span>
        </div>

        {editReportId === reportId && (
          <QuestionEditForm
            accessKey={accessKey}
            report={report}
            onCancel={() => setEditReportId(null)}
            onSaved={handleQuestionSaved}
          />
        )}
      </article>
    );
  };

  return (
    <div className="space-y-4">
      <section className="red-glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black text-white">🚩 بلاغات الأسئلة</h2>
            <p className="text-[11px] text-[#E8D6D6]/70">
              كل بلاغ بيوصل من الطلاب من زر «السؤال ده غلط؟» — إما وهو بيمتحن تحت السؤال، أو من
              صفحة النتيجة في «عرض أخطائك» أو «بلّغ عن سؤال في الامتحان». علّم البلاغ بـ«اتُراجع»
              أول ما تشوفه، والباقي يفضل في «لسه». ولو السؤال نفسه غلط، دوس «عدّل السؤال» وحلّه من
              هنا على طول.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="touch-press inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0D0102]/70 hover:bg-[#2A0306] border border-[#FF4B4B]/30 text-[#F4F0F0] text-xs font-black cursor-pointer transition-colors"
          >
            <IconRefresh className="size-3.5" />
            تحديث
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 px-3 py-2">
            <div className="text-[10px] font-bold text-[#E8D6D6]/70">لسه</div>
            <div className="text-xl font-black text-white tabular-nums">{openReports.length}</div>
          </div>
          <div className="rounded-xl bg-[#0D0102]/70 border border-emerald-400/25 px-3 py-2">
            <div className="text-[10px] font-bold text-[#E8D6D6]/70">اتُراجع</div>
            <div className="text-xl font-black text-white tabular-nums">{reviewedReports.length}</div>
          </div>
        </div>
      </section>

      {loading ? (
        <p className="text-xs text-[#E8D6D6]/70 py-8 text-center">جاري تحميل البلاغات...</p>
      ) : error ? (
        <div className="py-8 text-center space-y-3">
          <p className="text-xs font-bold text-[#FF8D8D]">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="px-4 py-2 rounded-xl bg-[#D90D0D] text-white text-xs font-black cursor-pointer"
          >
            حاول تاني
          </button>
        </div>
      ) : reports.length === 0 ? (
        <p className="text-xs text-[#E8D6D6]/60 py-8 text-center bg-[#2A0306]/30 rounded-2xl border border-[#FF4B4B]/15">
          مفيش بلاغات لحد دلوقتي.
        </p>
      ) : (
        <>
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-black text-white">لسه</h3>
              <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/25 border border-[#FF4B4B]/30 text-[10px] font-black text-white tabular-nums">
                {openReports.length}
              </span>
            </div>
            {openReports.length === 0 ? (
              <p className="text-[11px] text-[#E8D6D6]/60 bg-[#2A0306]/30 rounded-2xl border border-[#FF4B4B]/15 px-3 py-4 text-center">
                كله اتُراجع ✅
              </p>
            ) : (
              <div className="space-y-2.5">{openReports.map(renderCard)}</div>
            )}
          </section>

          <section className="space-y-2.5">
            <button
              type="button"
              onClick={() => setShowReviewed((prev) => !prev)}
              className="flex w-full items-center gap-2 cursor-pointer"
            >
              <h3 className="text-xs font-black text-[#E8D6D6]">اتُراجع</h3>
              <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-black text-emerald-100 tabular-nums">
                {reviewedReports.length}
              </span>
              <span className="ms-auto text-[10px] font-bold text-[#E8D6D6]/50">
                {showReviewed ? 'إخفاء' : 'إظهار'}
              </span>
            </button>
            {showReviewed &&
              (reviewedReports.length === 0 ? (
                <p className="text-[11px] text-[#E8D6D6]/60 bg-[#2A0306]/30 rounded-2xl border border-[#FF4B4B]/15 px-3 py-4 text-center">
                  مفيش بلاغات متعلّمة كـ«اتُراجع» لسه.
                </p>
              ) : (
                <div className="space-y-2.5">{reviewedReports.map(renderCard)}</div>
              ))}
          </section>
        </>
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-white text-xs font-black shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
};

export default RegistrationsReportsTab;
