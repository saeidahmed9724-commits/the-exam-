import React, { useEffect, useState } from 'react';
import {
  fetchRegistrations,
  RegistrationsPayload,
  RegistrationStudent,
} from '../services/registrationService';

/**
 * Private dashboard: who registered, how many times each student entered, and
 * how they did in the exams. It only answers with the key from the private
 * link, and nothing in the site links here.
 */
const RegistrationsView: React.FC<{ accessKey?: string }> = ({ accessKey }) => {
  const [busy, setBusy] = useState(Boolean(accessKey));
  const [error, setError] = useState('');
  const [data, setData] = useState<RegistrationsPayload | null>(null);

  useEffect(() => {
    if (!accessKey) {
      setError('الرابط مش كامل');
      setBusy(false);
      return;
    }
    let cancelled = false;
    void fetchRegistrations(accessKey).then((res) => {
      if (cancelled) return;
      setBusy(false);
      if (res.error) setError(res.error);
      else setData(res.data ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [accessKey]);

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
        <p className="text-slate-400 text-sm font-bold mb-6">صفحة خاصة</p>

        {busy && <p className="text-slate-400 font-bold">بيحمّل...</p>}

        {!busy && error && (
          <div className="bg-[#081A3A]/95 border border-[#FF4A70]/30 rounded-2xl p-6 max-w-sm">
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
              <table className="w-full text-sm min-w-[820px]">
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
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 && (
                    <tr>
                      <td colSpan={9} className="p-4 text-center text-slate-400 font-bold">
                        مفيش تسجيلات لسه
                      </td>
                    </tr>
                  )}
                  {students.map((s, i) => (
                    <tr key={`${s.name}-${s.committee}-${i}`} className="border-t border-white/5">
                      <td className="p-3 font-bold text-white">{s.name}</td>
                      <td className="p-3">{s.committee}</td>
                      <td className="p-3">{s.visits}</td>
                      <td className="p-3">{s.exams}</td>
                      <td className="p-3">{pct(s.avg_pct)}</td>
                      <td className="p-3">{pct(s.best_pct)}</td>
                      <td className="p-3">{pct(s.last_pct)}</td>
                      <td className="p-3">{s.passed}</td>
                      <td className="p-3 text-slate-400">{fmt(s.last_seen)}</td>
                    </tr>
                  ))}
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
