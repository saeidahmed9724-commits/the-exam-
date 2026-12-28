import React, { useMemo, useState } from 'react';
import { SiteRatingsPayload } from '../services/ratingService';
import { fmtDate } from './registrationsShared';

interface Props {
  siteRatings: SiteRatingsPayload | null;
}

type RatingFilter = 'all' | 'with_comments' | '5' | 'low';

/**
 * Dedicated student site ratings & feedback tab preserved from upstream
 * and styled in the organized executive dashboard layout.
 */
const RegistrationsRatingsTab: React.FC<Props> = ({ siteRatings }) => {
  const [filter, setFilter] = useState<RatingFilter>('all');

  const filteredRatings = useMemo(() => {
    const list = siteRatings?.ratings ?? [];
    if (filter === 'with_comments') return list.filter((r) => Boolean((r.comment || '').trim()));
    if (filter === '5') return list.filter((r) => Number(r.stars) === 5);
    if (filter === 'low') return list.filter((r) => Number(r.stars) <= 3);
    return list;
  }, [siteRatings, filter]);

  const commentsCount = useMemo(
    () => (siteRatings?.ratings ?? []).filter((r) => Boolean((r.comment || '').trim())).length,
    [siteRatings]
  );

  if (!siteRatings || siteRatings.total === 0) {
    return (
      <section className="red-glass-panel rounded-2xl p-8 text-center space-y-2">
        <h2 className="text-base font-black text-white">تقييم الطلاب للموقع</h2>
        <p className="text-xs font-bold text-[#E8D6D6]/75">
          أول ما الطلبة تقيّم بعد الامتحان، التقييمات والآراء هتظهر هنا.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {/* Average + Distribution Summary */}
      <section className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black text-white">تقييم الطلاب للموقع</h2>
            <p className="text-[11px] text-[#E8D6D6]/70">
              تقييم واحد لكل طالب بعد إنهاء الامتحانات
            </p>
          </div>
          <span className="px-3 py-1 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 text-xs font-black text-white tabular-nums">
            {siteRatings.total} تقييم · {commentsCount} تعليق
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
          <div className="md:col-span-4 bg-[#0D0102]/70 border border-[#FF4B4B]/20 rounded-xl p-4 flex flex-col items-center justify-center text-center space-y-1.5">
            <div className="text-3xl sm:text-4xl font-black text-white tabular-nums">
              {siteRatings.avg === null ? '—' : siteRatings.avg.toFixed(1)}
              <span className="text-sm font-bold text-[#E8D6D6]/60"> / 5</span>
            </div>
            <div className="text-lg text-[#FF4B4B] tracking-wide" dir="ltr">
              {'★'.repeat(Math.round(siteRatings.avg ?? 0))}
              <span className="text-[#E8D6D6]/25">
                {'★'.repeat(5 - Math.round(siteRatings.avg ?? 0))}
              </span>
            </div>
            <div className="text-[11px] font-bold text-[#E8D6D6]/75">متوسط التقييم العام</div>
          </div>

          <div className="md:col-span-8 bg-[#0D0102]/70 border border-[#FF4B4B]/20 rounded-xl p-4 space-y-2 flex flex-col justify-center">
            {[5, 4, 3, 2, 1].map((starValue) => {
              const row = siteRatings.distribution.find((d) => Number(d.stars) === starValue);
              const count = row ? Number(row.count) : 0;
              const width =
                siteRatings.total > 0 ? Math.round((count * 100) / siteRatings.total) : 0;
              return (
                <div key={starValue} className="flex items-center gap-2.5">
                  <span className="text-xs font-black text-[#E8D6D6] w-9 shrink-0 tabular-nums">
                    {starValue} ★
                  </span>
                  <div className="flex-1 h-2.5 bg-[#2A0306] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#8A0A0A] to-[#FF4B4B] rounded-full"
                      style={{ width: `${width}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-[#E8D6D6]/75 w-12 text-left shrink-0 tabular-nums">
                    {count} ({width}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Filter + Comments List */}
      <section className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-black text-white">آراء وتعليقات الطلاب</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `الكل (${siteRatings.ratings.length})` },
                { id: 'with_comments', label: `بتعليق (${commentsCount})` },
                { id: '5', label: '5 نجوم' },
                { id: 'low', label: '3 نجوم فأقل' },
              ] as { id: RatingFilter; label: string }[]
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`touch-press px-3 py-1 rounded-xl text-[11px] font-black cursor-pointer transition-colors ${
                  filter === pill.id
                    ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                    : 'bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-[#E8D6D6] hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {filteredRatings.length === 0 ? (
          <p className="text-xs font-bold text-[#E8D6D6]/65 py-4 text-center">
            لا توجد تقييمات مطابقة لهذا الفلتر.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[28rem] overflow-y-auto custom-scrollbar pr-1">
            {filteredRatings.map((r, idx) => (
              <div
                key={`${r.name}-${r.created_at}-${idx}`}
                className="bg-[#0D0102]/70 border border-[#FF4B4B]/20 rounded-xl p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-white truncate">
                    {r.name}
                    <span className="text-[#E8D6D6]/65 font-bold"> · لجنة #{r.committee}</span>
                  </span>
                  <span className="text-xs text-[#FF4B4B] shrink-0" dir="ltr">
                    {'★'.repeat(Number(r.stars) || 0)}
                  </span>
                </div>
                {r.comment && r.comment.trim() ? (
                  <p className="text-xs text-[#E8D6D6]/90 whitespace-pre-wrap break-words leading-relaxed">
                    {r.comment}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#E8D6D6]/50 italic">تقييم بالنجوم بدون تعليق</p>
                )}
                <p className="text-[10px] text-[#E8D6D6]/55">{fmtDate(r.created_at)}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default RegistrationsRatingsTab;
