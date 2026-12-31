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
      className="red-glass-panel holo-border rounded-2xl p-4 sm:p-5 space-y-3"
      dir="rtl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-black text-white">تعديلات البيانات</h2>
          <p className="text-[10px] text-[#E8D6D6]/65 mt-0.5">الاسم واللجنة قبل وبعد التعديل، الأحدث أولاً</p>
        </div>
        <label className="sr-only" htmlFor="identity-change-filter">بحث في تعديلات البيانات</label>
        <input
          id="identity-change-filter"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ابحث بالاسم أو رقم اللجنة"
          className="w-full sm:w-64 bg-[#0D0102]/75 border border-[#FF4B4B]/25 rounded-xl px-3 py-2 text-xs text-white placeholder:text-[#E8D6D6]/45 focus:outline-none focus:border-[#FF4B4B]/60"
        />
      </div>

      {loading ? (
        <p className="text-xs text-[#E8D6D6]/70 py-3 text-center">جاري تحميل سجل التعديلات...</p>
      ) : error ? (
        <p role="status" className="text-xs text-amber-200 py-3 text-center">{error}</p>
      ) : filtered.length === 0 ? (
        <p className="text-xs text-[#E8D6D6]/65 py-3 text-center">
          {query ? 'مفيش تعديلات مطابقة للبحث.' : 'لسه مفيش تعديلات بيانات مسجلة.'}
        </p>
      ) : (
        <div className="space-y-2">
          {filtered.slice(0, 8).map((change) => (
            <article
              key={change.id}
              className="rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/20 px-3 py-2.5 space-y-1.5"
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
            <p className="text-[10px] text-[#E8D6D6]/60 text-center">
              يعرض أحدث 8 من {filtered.length} تعديل مطابق.
            </p>
          )}
        </div>
      )}
      <p className="text-[10px] text-[#E8D6D6]/50">السجل يوضح البيانات المحفوظة ووقتها، ولا يثبت هوية الشخص الذي أجرى التعديل.</p>
    </section>
  );
};

export default RegistrationsIdentityChangesPanel;
