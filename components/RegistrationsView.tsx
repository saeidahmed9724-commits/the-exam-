import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteStudent,
  fetchRegistrations,
  RegistrationsPayload,
  RegistrationStudent,
} from '../services/registrationService';

const REFRESH_MS = 30000;

/**
 * Private dashboard: who registered, how many times each student entered, and
 * how they did in the exams. It only answers with the key from the private
 * link, refreshes itself every 30 seconds, and nothing in the site links here.
 */
const RegistrationsView: React.FC<{ accessKey?: string }> = ({ accessKey }) => {
  const [busy, setBusy] = useState(Boolean(accessKey));
  const [error, setError] = useState('');
  const [data, setData] = useState<RegistrationsPayload | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [deleting, setDeleting] = useState<string>('');
  const mounted = useRef(true);

  const load = useCallback(
    async (showSpinner: boolean) => {
      if (!accessKey) return;
      if (showSpinner) setBusy(true);
      const res = await fetchRegistrations(accessKey);
      if (!mounted.current) return;
      setBusy(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      setError('');
      setData(res.data ?? null);
      setUpdatedAt(
        new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    },
    [accessKey]
  );

  useEffect(() => {
    mounted.current = true;
    if (!accessKey) {
      setError('الرابط مش كامل');
      setBusy(false);
      return;
    }
    void load(true);
    const timer = setInterval(() => {
      void load(false);
    }, REFRESH_MS);
    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, [accessKey, load]);

  const remove = async (student: RegistrationStudent) => {
    const ok = window.confirm(
      `متأكد إنك عايز تمسح "${student.name}" (لجنة ${student.committee}) وكل نتايجه؟`
    );
    if (!ok || !accessKey) return;
    setDeleting(`${student.name}-${student.committee}`);
    const res = await deleteStudent(accessKey, student.name, student.committee);
    setDeleting('');
    if (res.error) {
      setError(res.error);
      return;
    }
    await load(false);
  };

  const fmt = (iso: string | null) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
    } catch {
      return iso;
    }
  };

  const pct = (v: number | null) => (v === null || v === undefined ? '—' : `${v}%`);

  const students: RegistrationStudent[] = data?.students ?? [];

  return (
    <div className="min-h-screen bg-[#030817] text-[#C7D4F5] p-4 md:p-8" dir="rtl">
      <div className="max-w-5xl mx-auto">
        <h1 className="text-2xl md:text-3xl font-black text-white mb-1">سجل الطلبة</h1>
        <div className="flex items-center gap-3 mb-6 flex-wrap">
          <p className="text-slate-400 text-sm font-bold">صفحة خاصة</p>
          {updatedAt && <span className="text-slate-500 text-xs font-bold">آخر تحديث {updatedAt}</span>}
          <button
            onClick={() => void load(true)}
            className="text-[#00C8FF] text-xs font-black border border-[#00C8FF]/30 rounded-lg px-3 py-1"
          >
            تحديث
          </button>
        </div>

        {busy && <p className="text-slate-400 font-bold">بيحمّل...</p>}

        {!busy && error && (
          <div className="bg-[#081A3A]/95 border border-[#FF4A70]/30 rounded-2xl p-6 max-w-sm mb-4">
            <p className="text-[#FF4A70] font-bold">{error}</p>
          </div>
        )}

        {!busy && data && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6 max-w-2xl">
              <div className="bg-[#081A3A]/95 border border-white/10 rounded-2xl p-4 text-center">
                <div className="text-3xl font-black text-[#00C8FF]">{data.total_students}</div>
                <div className="text-xs font-bold text-slate-400 mt-1">طالب مسجل</div>
              </div>
              <div className="bg-[#081A3A]/95 border border-white/10 rounded-2xl p-4 text-center">
                <div className="text-3xl font-black text-[#00C8FF]">{data.total_signins}</div>
                <div className="text-xs font-bold text-slate-400 mt-1">مرة دخول</div>
              </div>
              <div className="bg-[#081A3A]/95 border border-white/10 rounded-2xl p-4 text-center">
                <div className="text-3xl font-black text-[#00C8FF]">{data.unlinked_results ?? 0}</div>
                <div className="text-xs font-bold text-slate-400 mt-1">امتحان بدون اسم</div>
              </div>
            </div>

            <div className="bg-[#081A3A]/95 border border-white/10 rounded-2xl overflow-x-auto">
              <table className="w-full text-sm min-w-[880px]">
                <thead className="bg-white/5 text-slate-300">
                  <tr>
                    <th className="p-3 text-right font-black">الاسم</th>
                    <th className="p-3 text-right font-black">رقم اللجنة</th>
                    <th className="p-3 text-right font-black">دخول</th>
                    <th className="p-3 text-right font-black">امتحانات</th>
                    <th className="p-3 text-right font-black">المتوسط</th>
                    <th className="p-3 text-right font-black">أفضل</th>
                    <th className="p-3 text-right font-black">آخر نتيجة</th>
                    <th className="p-3 text-right font-black">نجح</th>
                    <th className="p-3 text-right font-black">آخر دخول</th>
                    <th className="p-3 text-right font-black">حذف</th>
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 && (
                    <tr>
                      <td colSpan={10} className="p-4 text-center text-slate-400 font-bold">
                        مفيش تسجيلات لسه
                      </td>
                    </tr>
                  )}
                  {students.map((s, i) => {
                    const rowKey = `${s.name}-${s.committee}-${i}`;
                    const isDeleting = deleting === `${s.name}-${s.committee}`;
                    return (
                      <tr key={rowKey} className="border-t border-white/5">
                        <td className="p-3 font-bold text-white">{s.name}</td>
                        <td className="p-3">{s.committee}</td>
                        <td className="p-3">{s.visits}</td>
                        <td className="p-3">{s.exams}</td>
                        <td className="p-3">{pct(s.avg_pct)}</td>
                        <td className="p-3">{pct(s.best_pct)}</td>
                        <td className="p-3">{pct(s.last_pct)}</td>
                        <td className="p-3">{s.passed}</td>
                        <td className="p-3 text-slate-400">{fmt(s.last_seen)}</td>
                        <td className="p-3">
                          <button
                            onClick={() => void remove(s)}
                            disabled={isDeleting}
                            className="text-[#FF4A70] text-xs font-black border border-[#FF4A70]/30 rounded-lg px-3 py-1 disabled:opacity-50"
                          >
                            {isDeleting ? '...' : 'حذف'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default RegistrationsView;
