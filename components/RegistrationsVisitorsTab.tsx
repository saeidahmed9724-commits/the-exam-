import React, { useMemo, useState } from 'react';
import { GeneralVisitorRecord } from '../types';
import { fmtDate, formatRelativeAr, IconSearch } from './registrationsShared';

interface Props {
  visitors: GeneralVisitorRecord[];
}

type VisitorFilter = 'all' | 'named' | 'unnamed' | 'with_ip';

/**
 * Clean, searchable general visitors & network telemetry view
 * with responsive mobile cards and a full desktop table.
 */
const RegistrationsVisitorsTab: React.FC<Props> = ({ visitors }) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<VisitorFilter>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visitors.filter((v) => {
      if (filter === 'named' && !v.studentName) return false;
      if (filter === 'unnamed' && v.studentName) return false;
      if (filter === 'with_ip' && !v.telemetry?.ip) return false;
      if (!q) return true;
      const t = v.telemetry;
      return [
        v.studentName,
        v.studentCommittee,
        v.visitorId,
        t.ip,
        t.city,
        t.region,
        t.country,
        t.deviceLabel,
        t.os,
        t.browser,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q));
    });
  }, [visitors, query, filter]);

  const withIpCount = useMemo(
    () => visitors.filter((v) => Boolean(v.telemetry?.ip)).length,
    [visitors]
  );

  return (
    <section className="space-y-4">
      {/* Unified Search & Filter Bar */}
      <div className="red-glass-panel rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1">
            <IconSearch className="size-4 text-[#E8D6D6]/60 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث بالاسم، اللجنة، الـ IP، المدينة، أو المتصفح..."
              className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-white placeholder:text-[#E8D6D6]/60 text-xs sm:text-sm focus:outline-none focus:border-[#FF4B4B]"
            />
          </div>
          <div className="text-xs font-bold text-[#E8D6D6]/80 shrink-0">
            {filtered.length} من أصل {visitors.length} · بـ IP: {withIpCount}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `الكل (${visitors.length})` },
              { id: 'with_ip', label: `لديهم IP (${withIpCount})` },
              { id: 'named', label: 'مسجلون بالاسم' },
              { id: 'unnamed', label: 'زوار بدون اسم' },
            ] as { id: VisitorFilter; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`touch-press px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                filter === item.id
                  ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                  : 'bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-[#E8D6D6] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="red-glass-panel rounded-2xl p-8 text-center text-sm text-[#E8D6D6]/75">
          {visitors.length === 0
            ? 'لا توجد زيارات مسجلة في السجل العام بعد. يتم تسجيل كل زائر تلقائياً عند فتح الموقع.'
            : 'لا توجد نتائج مطابقة للبحث في سجل الزوار.'}
        </div>
      ) : (
        <>
          {/* Mobile Visitor Cards (< lg) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
            {filtered.map((v) => {
              const t = v.telemetry;
              const geo =
                [t.city, t.region, t.country].filter(Boolean).join('، ') ||
                (t.ip ? 'غير متاح' : 'بانتظار دخول جديد');
              return (
                <div
                  key={v.visitorId}
                  className="red-glass-panel rounded-2xl p-4 space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-black text-sm text-white truncate">
                        {v.studentName || 'زائر بدون تسجيل اسم'}
                      </div>
                      <div className="text-[11px] text-[#E8D6D6]/70">
                        {v.studentCommittee
                          ? `لجنة #${v.studentCommittee}`
                          : `معرف: ${v.visitorId.slice(0, 8)}`}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-[#0D0102]/75 border border-[#FF4B4B]/25 text-[11px] font-black text-white shrink-0">
                      {v.visits} زيارة
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15 text-[11px]">
                    <div>
                      <span className="text-[#E8D6D6]/60 block">IP والموقع</span>
                      <span className="font-mono font-bold text-[#FF4B4B] block truncate" dir="ltr">
                        {t.ip || '—'}
                      </span>
                      <span className="text-[#E8D6D6]/80 truncate block">{geo}</span>
                    </div>
                    <div>
                      <span className="text-[#E8D6D6]/60 block">الجهاز والمتصفح</span>
                      <span className="font-bold text-white block truncate">
                        {t.deviceLabel || '—'}
                      </span>
                      <span className="text-[#E8D6D6]/80 truncate block">
                        {t.os || '—'} · {t.browser || '—'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#E8D6D6]/70">
                    <span className="truncate max-w-[60%]">
                      {t.referrer || (t.ip ? 'دخول مباشر' : '—')}
                    </span>
                    <span>{formatRelativeAr(v.lastSeen)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Visitors Table (>= lg) */}
          <div className="hidden lg:block red-glass-panel rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#0D0102]/85 text-[#F4F0F0] border-b border-[#FF4B4B]/20 text-xs">
                  <tr>
                    <th className="p-3.5 text-right font-black">الزائر / الطالب</th>
                    <th className="p-3.5 text-right font-black">IP والموقع</th>
                    <th className="p-3.5 text-right font-black">الجهاز والنظام</th>
                    <th className="p-3.5 text-right font-black">المتصفح والشاشة</th>
                    <th className="p-3.5 text-right font-black">المصدر والشبكة</th>
                    <th className="p-3.5 text-center font-black">زيارات</th>
                    <th className="p-3.5 text-right font-black">آخر دخول</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((v) => {
                    const t = v.telemetry;
                    const geo =
                      [t.city, t.region, t.country].filter(Boolean).join('، ') ||
                      (t.ip ? 'غير متاح' : 'بانتظار دخول بعد التحديث');
                    return (
                      <tr
                        key={v.visitorId}
                        className="border-t border-[#FF4B4B]/12 hover:bg-[#0D0102]/45 transition-colors"
                      >
                        <td className="p-3.5">
                          <div className="font-black text-white">
                            {v.studentName || 'زائر بدون تسجيل اسم'}
                          </div>
                          <div className="text-[11px] text-[#E8D6D6]/70">
                            {v.studentCommittee
                              ? `لجنة #${v.studentCommittee}`
                              : `معرف: ${v.visitorId.slice(0, 8)}`}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div className="font-mono font-bold text-[#FF4B4B]" dir="ltr">
                            {t.ip || 'سيُسجَّل عند الدخول'}
                          </div>
                          <div className="text-[11px] text-[#E8D6D6]/75">{geo}</div>
                        </td>
                        <td className="p-3.5">
                          <div className="font-bold text-white">{t.deviceLabel || '—'}</div>
                          <div className="text-[11px] text-[#E8D6D6]/75">{t.os || '—'}</div>
                        </td>
                        <td className="p-3.5">
                          <div className="font-bold text-white">{t.browser || '—'}</div>
                          <div className="text-[11px] text-[#E8D6D6]/75">
                            {t.screen || '—'} {t.language ? `· ${t.language}` : ''}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div className="text-white font-bold truncate max-w-[160px]">
                            {t.referrer || (t.ip ? 'دخول مباشر' : '—')}
                          </div>
                          <div className="text-[11px] text-[#E8D6D6]/75">
                            {t.networkType || '—'} {t.timezone ? `· ${t.timezone}` : ''}
                          </div>
                        </td>
                        <td className="p-3.5 text-center font-black text-white tabular-nums">
                          {v.visits}
                        </td>
                        <td className="p-3.5 text-xs text-[#E8D6D6]/85">
                          {formatRelativeAr(v.lastSeen)}
                          <span className="block text-[10px] text-[#E8D6D6]/55">
                            {fmtDate(v.lastSeen)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

export default RegistrationsVisitorsTab;
