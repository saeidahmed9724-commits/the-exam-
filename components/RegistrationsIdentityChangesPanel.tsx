import React, { useMemo, useState } from 'react';
import { IdentityChangeRecord } from '../services/registrationService';

interface Props {
  changes: IdentityChangeRecord[];
  loading: boolean;
  error: string;
}

function formatWhen(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
}

const RegistrationsIdentityChangesPanel: React.FC<Props> = ({ changes, loading, error }) => {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('ar');
    if (!q) return changes;
    return changes.filter((change) =>
      [change.old_name, change.old_committee, change.new_name, change.new_committee]
        .join(' ')
        .toLocaleLowerCase('ar')
        .includes(q)
    );
  }, [changes, query]);

  return (
    <section
      aria-label="تعديلات البيانات"
      className="red-glass-panel rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 space-y-3 border border-white/10"
      dir="rtl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex items-center gap-2.5 text-right cursor-pointer group"
        >
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/5 border border-white/10 text-xs font-black text-[#E8D6D6] group-hover:text-white transition-colors">
            {expanded ? '−' : '+'}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xs sm:text-sm font-black text-white">تعديلات البيانات</h2>
              <span className="px-2 py-0.5 rounded-full bg-white/8 text-[10px] font-black text-[#E8D6D6] tabular-nums">
                {loading ? '...' : changes.length}
              </span>
            </div>
            <p className="text-[10.5px] text-[#E8D6D6]/60">
              {expanded ? 'الاسم واللجنة قبل وبعد التعديل، الأحدث أولاً' : 'اضغط لعرض سجل تغييرات الاسم أو اللجنة'}
            </p>
          </div>
        </button>

        {expanded && (
          <>
            <label className="sr-only" htmlFor="identity-change-filter">بحث في تعديلات البيانات</label>
            <input
              id="identity-change-filter"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث بالاسم أو رقم اللجنة"
              className="w-full sm:w-64 bg-[#0D0102]/75 border border-white/12 rounded-xl px-3 py-2 text-xs text-white placeholder:text-[#E8D6D6]/45 focus:outline-none focus:border-[#FF4B4B]/60"
            />
          </>
        )}
      </div>

      {expanded && (loading ? (
        <p className="text-xs text-[#E8D6D6]/70 py-3 text-center">جاري تحميل سجل التعديلات...</p>
      ) : error ? (
        <p role="status" className="text-xs text-amber-200 py-3 text-center">{error}</p>
      ) : filtered.length === 0 ? (
        <p className="text-xs text-[#E8D6D6]/65 py-3 text-center">
          {query ? 'مفيش تعديلات مطابقة للبحث.' : 'لسه مفيش تعديلات بيانات مسجلة.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {filtered.slice(0, 8).map((change) => (
            <article
              key={change.id}
              className="rounded-xl bg-[#0D0102]/55 border border-white/10 px-3 py-2.5 space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] text-[#E8D6D6]/70">
                <span>من {change.old_name} · لجنة #{change.old_committee}</span>
                <time dateTime={change.created_at}>{formatWhen(change.created_at)}</time>
              </div>
              <div className="text-xs font-black text-white">
                إلى {change.new_name} · لجنة #{change.new_committee}
              </div>
            </article>
          ))}
          {filtered.length > 8 && (
            <p className="text-[10px] text-[#E8D6D6]/60 text-center md:col-span-2">
              يعرض أحدث 8 من {filtered.length} تعديل مطابق.
            </p>
          )}
        </div>
      ))}
      {expanded && (
        <p className="text-[10px] text-[#E8D6D6]/50">السجل يوضح البيانات المحفوظة ووقتها، ولا يثبت هوية الشخص الذي أجرى التعديل.</p>
      )}
    </section>
  );
};

export default RegistrationsIdentityChangesPanel;
