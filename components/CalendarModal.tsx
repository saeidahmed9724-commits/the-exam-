import React, { useMemo, useState } from 'react';
import { CalendarEventItem, Grade3Branch } from '../types';
import {
  CALENDAR_CATEGORY_META,
  formatEventDateAr,
  formatEventTimeAr,
  getDaysLeftBadge,
  getTodayYYYYMMDD,
  getUpcomingCalendarEvents,
} from '../services/calendarService';

interface CalendarModalProps {
  events: CalendarEventItem[];
  onClose: () => void;
  initialBranch?: Grade3Branch | null;
}

const WEEKDAYS_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

function toYYYYMMDD(year: number, monthZeroBased: number, day: number): string {
  return `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

type CalendarBranchFilter = 'ALL' | 'BANKS' | 'PROJECTS' | 'EXAMS';

const CalendarModal: React.FC<CalendarModalProps> = ({
  events,
  onClose,
  initialBranch = null,
}) => {
  const todayStr = getTodayYYYYMMDD();
  const nowDate = new Date();
  const [viewYear, setViewYear] = useState(nowDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(nowDate.getMonth()); // 0..11
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [showAllSchedule, setShowAllSchedule] = useState(false);
  const [branchFilter, setBranchFilter] = useState<CalendarBranchFilter>(initialBranch || 'ALL');

  const filteredEvents = useMemo(() => {
    if (branchFilter === 'ALL') return events;
    if (branchFilter === 'BANKS') {
      return events.filter((e) => (e.subjectTitle || '').includes('البنوك'));
    }
    if (branchFilter === 'PROJECTS') {
      return events.filter((e) => (e.subjectTitle || '').includes('المشروعات'));
    }
    return events.filter((e) => e.category === 'exam');
  }, [events, branchFilter]);

  const upcomingEvents = useMemo(() => getUpcomingCalendarEvents(filteredEvents), [filteredEvents]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    filteredEvents.forEach((ev) => {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    });
    return map;
  }, [filteredEvents]);

  const monthTitle = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).toLocaleDateString('ar-EG', {
      month: 'long',
      year: 'numeric',
    });
  }, [viewYear, viewMonth]);

  // Build Saturday-first month cells
  const calendarCells = useMemo(() => {
    const firstDayJs = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
    const startOffset = (firstDayJs + 1) % 7; // Convert so Saturday=0, Sun=1..Fri=6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const displayedEvents = selectedDay
    ? eventsByDate.get(selectedDay) || []
    : showAllSchedule
      ? filteredEvents
      : upcomingEvents;

  const hasBranches = useMemo(
    () =>
      events.some(
        (e) =>
          (e.subjectTitle || '').includes('البنوك') ||
          (e.subjectTitle || '').includes('المشروعات')
      ),
    [events]
  );

  return (
    <div className="fixed inset-0 bg-[#0D0102]/92 backdrop-blur-md flex items-end sm:items-center justify-center z-[115] p-0 sm:p-4 animate-fade-in">
      <div className="w-full max-w-4xl red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-4 sm:p-6 pb-safe sm:pb-6 shadow-2xl max-h-[90dvh] overflow-y-auto space-y-5 animate-sheet-up sm:animate-card-3d-in text-right">
        <div className="sm:hidden w-12 h-1.5 rounded-full bg-[#FF4B4B]/45 mx-auto" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#FF4B4B]/25 pb-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center text-lg font-black shrink-0 shadow-[0_0_16px_rgba(255,75,75,0.45)]">
              📅
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-black text-white truncate">
                تقويم الأحداث والمواعيد القادمة
              </h2>
              <p className="text-[11px] sm:text-xs text-[#E8D6D6]/75 font-bold">
                {upcomingEvents.length > 0
                  ? `${upcomingEvents.length} حدث قادم مسجل للطلاب`
                  : 'لا توجد أحداث قادمة مسجلة حالياً'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="touch-press p-2 rounded-xl bg-[#2A0306] hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white text-xs font-black cursor-pointer shrink-0"
            aria-label="إغلاق الكالندر"
          >
            ✕
          </button>
        </div>

        {/* Branch / Type Filter Bar */}
        {hasBranches && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {(
              [
                { id: 'ALL', label: `الكل (${events.length})` },
                { id: 'BANKS', label: '🏦 البنوك وأسواق المال' },
                { id: 'PROJECTS', label: '🏭 المشروعات الصناعية' },
                { id: 'EXAMS', label: '📝 الكويزات والامتحانات' },
              ] as { id: CalendarBranchFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBranchFilter(tab.id)}
                className={`touch-press px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black transition-all cursor-pointer border ${
                  branchFilter === tab.id
                    ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_0_14px_rgba(255,75,75,0.45)]'
                    : 'bg-[#2A0306]/70 text-[#E8D6D6] border-[#FF4B4B]/25 hover:text-white hover:border-[#FF4B4B]/50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Two-column layout on Desktop / Stacked on Mobile */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Interactive Month Grid */}
          <div className="lg:col-span-6 bg-[#2A0306]/50 border border-[#FF4B4B]/25 rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={goPrevMonth}
                className="px-3 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-white text-xs font-black cursor-pointer"
              >
                →
              </button>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black text-white">{monthTitle}</h3>
                <button
                  type="button"
                  onClick={() => {
                    const n = new Date();
                    setViewYear(n.getFullYear());
                    setViewMonth(n.getMonth());
                    setSelectedDay(null);
                  }}
                  className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/40 text-[10px] font-black text-white cursor-pointer"
                >
                  اليوم
                </button>
              </div>
              <button
                type="button"
                onClick={goNextMonth}
                className="px-3 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-white text-xs font-black cursor-pointer"
              >
                ←
              </button>
            </div>

            {/* Weekday headers */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS_AR.map((wd) => (
                <div
                  key={wd}
                  className="text-[10px] sm:text-[11px] font-black text-[#E8D6D6]/75 py-1"
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((day, idx) => {
                if (day === null) {
                  return <div key={`empty_${idx}`} className="h-10 sm:h-11" />;
                }
                const dateStr = toYYYYMMDD(viewYear, viewMonth, day);
                const dayEvents = eventsByDate.get(dateStr) || [];
                const isToday = dateStr === todayStr;
                const isSelected = selectedDay === dateStr;
                const hasEvents = dayEvents.length > 0;

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setSelectedDay(isSelected ? null : dateStr)}
                    className={`h-10 sm:h-11 rounded-xl flex flex-col items-center justify-center relative text-xs sm:text-sm font-black transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_0_16px_rgba(255,75,75,0.5)]'
                        : hasEvents
                          ? 'bg-[#D90D0D]/30 text-white border-[#FF4B4B]/60 hover:bg-[#D90D0D]/50'
                          : isToday
                            ? 'bg-[#2A0306] text-white border-[#FF4B4B]'
                            : 'bg-[#0D0102]/50 text-[#E8D6D6] border-transparent hover:border-[#FF4B4B]/30'
                    }`}
                  >
                    <span>{day}</span>
                    {hasEvents && (
                      <span
                        className={`px-1 min-w-[14px] h-[14px] rounded-full text-[9px] leading-[14px] font-black mt-0.5 ${
                          isSelected
                            ? 'bg-[#8A0A0A] text-white'
                            : 'bg-[#FF4B4B] text-white shadow-[0_0_6px_#FF4B4B]'
                        }`}
                      >
                        {dayEvents.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Events List */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-white">
                {selectedDay
                  ? `أحداث يوم ${formatEventDateAr(selectedDay)}`
                  : showAllSchedule
                    ? `كل الجدول (${filteredEvents.length})`
                    : `الأحداث القادمة (${upcomingEvents.length})`}
              </h3>
              <div className="flex items-center gap-1.5">
                {!selectedDay && filteredEvents.length > upcomingEvents.length && (
                  <button
                    type="button"
                    onClick={() => setShowAllSchedule((v) => !v)}
                    className="px-3 py-1 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs font-black text-white cursor-pointer"
                  >
                    {showAllSchedule ? `القادمة فقط (${upcomingEvents.length})` : `كل الجدول (${filteredEvents.length})`}
                  </button>
                )}
                {selectedDay && (
                  <button
                    type="button"
                    onClick={() => setSelectedDay(null)}
                    className="px-3 py-1 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs font-black text-[#FF4B4B] hover:text-white cursor-pointer"
                  >
                    عرض كل الأحداث
                  </button>
                )}
              </div>
            </div>

            {displayedEvents.length === 0 ? (
              <div className="bg-[#2A0306]/40 border border-[#FF4B4B]/20 rounded-2xl p-6 text-center space-y-1.5">
                <p className="text-sm font-black text-white">
                  {selectedDay ? 'لا توجد أحداث في هذا اليوم' : 'لا توجد أحداث قادمة حالياً'}
                </p>
                <p className="text-xs text-[#E8D6D6]/70">
                  عند إضافة الإدارة أي مواعيد امتحانات أو مراجعات ستظهر هنا للجميع تلقائياً.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-0.5">
                {displayedEvents.map((ev) => {
                  const meta = CALENDAR_CATEGORY_META[ev.category] || CALENDAR_CATEGORY_META.general;
                  const daysBadge = getDaysLeftBadge(ev.date);
                  const timeAr = formatEventTimeAr(ev.time);

                  return (
                    <div
                      key={ev.id}
                      className="bg-[#2A0306]/55 border border-[#FF4B4B]/25 rounded-2xl p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/40 text-[10px] font-black text-white">
                            {meta.emoji} {meta.label}
                          </span>
                          {ev.subjectTitle && (
                            <span className="px-2 py-0.5 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/25 text-[10px] font-bold text-[#E8D6D6]">
                              {ev.subjectTitle}
                            </span>
                          )}
                        </div>
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[10px] font-black">
                          {daysBadge}
                        </span>
                      </div>

                      <h4 className="text-sm sm:text-base font-black text-white leading-snug">
                        {ev.title}
                      </h4>

                      {ev.description && (
                        <p className="text-xs text-[#E8D6D6]/85 leading-relaxed">
                          {ev.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-bold text-[#E8D6D6]/80">
                        <span>
                          📆 {formatEventDateAr(ev.date)}
                          {timeAr ? ` • ⏰ ${timeAr}` : ''}
                        </span>
                        {ev.link && (
                          <a
                            href={ev.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black"
                          >
                            فتح التفاصيل ←
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CalendarModal;
