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
const BINDER_RINGS = [0, 1, 2, 3, 4, 5, 6];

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
    <div
      className="fixed inset-0 bg-[#0D0102]/88 backdrop-blur-md flex items-end sm:items-center justify-center z-[115] p-0 sm:p-5 animate-fade-in"
      onClick={onClose}
    >
      {/* Physical Paper Stack Container */}
      <div
        className="relative w-full max-w-4xl pt-2 sm:pt-3 animate-sheet-up sm:animate-card-3d-in"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Underlying Paper Sheets (Depth Stack on Desktop) */}
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-x-3 top-4 -bottom-2.5 rounded-2xl bg-[#D8CFC6] border border-[#BEB2A6] shadow-lg rotate-[0.7deg]"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-x-1.5 top-3.5 -bottom-1.5 rounded-2xl bg-[#EAE2D9] border border-[#CFC3B7] shadow-md -rotate-[0.4deg]"
        />

        {/* Main Top Ivory Paper Sheet */}
        <div className="relative w-full bg-[#FAF6F0] text-[#1F0B0C] rounded-t-[24px] sm:rounded-[20px] border border-[#E4DACF] shadow-[0_28px_70px_rgba(0,0,0,0.75)] max-h-[90dvh] flex flex-col overflow-hidden text-right">
          {/* Spiral Binder Rings + Crimson Tear-Off Paper Header */}
          <div className="relative bg-gradient-to-b from-[#9E0B0B] to-[#7A0808] text-[#FAF6F0] px-4 sm:px-6 pt-3 pb-4 border-b-2 border-dashed border-[#5C0505]/45 shrink-0">
            {/* Realistic Spiral Binder Holes & Metallic Rings */}
            <div
              aria-hidden="true"
              className="flex items-center justify-around max-w-2xl mx-auto mb-2.5 px-4"
            >
              {BINDER_RINGS.map((ring) => (
                <div key={ring} className="flex flex-col items-center">
                  <span className="w-2.5 h-5 rounded-full bg-gradient-to-b from-[#F4F0F0] via-[#BFB6AE] to-[#6E645E] border border-[#3B332F]/60 shadow-[0_2px_4px_rgba(0,0,0,0.5)]" />
                  <span className="w-3.5 h-1.5 -mt-1 rounded-full bg-[#2A0306]/70" />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#FAF6F0] text-[#8A0A0A] flex flex-col items-center justify-center shrink-0 shadow-[0_3px_10px_rgba(0,0,0,0.28)] border border-white">
                  <span className="text-[9px] font-black leading-none uppercase opacity-75">
                    {nowDate.toLocaleDateString('ar-EG', { month: 'short' })}
                  </span>
                  <span className="text-base sm:text-lg font-black leading-none mt-0.5">
                    {nowDate.getDate()}
                  </span>
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-xl font-black text-white truncate tracking-tight">
                    مفكرة المواعيد والأحداث
                  </h2>
                  <p className="text-[11px] sm:text-xs text-[#F4E6E6]/90 font-bold">
                    {upcomingEvents.length > 0
                      ? `${upcomingEvents.length} موعد قادم مدوّن في الجدول`
                      : 'لا توجد مواعيد قادمة مسجلة حالياً'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="touch-press w-9 h-9 rounded-full bg-[#2A0306]/35 hover:bg-[#FAF6F0] text-white hover:text-[#8A0A0A] border border-white/25 text-xs font-black flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                aria-label="إغلاق الكالندر"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Paper Body Scrollable Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-safe sm:pb-6 space-y-5 bg-[#FAF6F0]">
            {/* Paper Index Divider Tabs */}
            {hasBranches && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E4DACF] pb-3">
                {(
                  [
                    { id: 'ALL', label: `الكل (${events.length})` },
                    { id: 'BANKS', label: '🏦 البنوك وأسواق المال' },
                    { id: 'PROJECTS', label: '🏭 المشروعات الصناعية' },
                    { id: 'EXAMS', label: '📝 الكويزات والامتحانات' },
                  ] as { id: CalendarBranchFilter; label: string }[]
                ).map((tab) => {
                  const active = branchFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setBranchFilter(tab.id)}
                      className={`touch-press px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black transition-all cursor-pointer border ${
                        active
                          ? 'bg-[#8A0A0A] text-[#FAF6F0] border-[#8A0A0A] shadow-[0_4px_12px_rgba(138,10,10,0.22)]'
                          : 'bg-[#EFE8DF] text-[#533D3D] border-[#DFD4C8] hover:bg-[#E7DDD1] hover:text-[#1F0B0C]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Open Paper Spread: Printed Month Page (Right) + Ruled Agenda Sheet (Left) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Right Column: Crisp Printed Month Paper Sheet */}
              <div className="lg:col-span-6 bg-[#FFFDF9] border border-[#E2D7CB] rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-[0_4px_14px_rgba(42,3,6,0.06)]">
                {/* Month Navigator */}
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-[#E2D7CB]">
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    aria-label="الشهر السابق"
                    className="touch-press w-8 h-8 rounded-lg bg-[#F3ECE4] hover:bg-[#8A0A0A] text-[#3B2323] hover:text-white border border-[#DED2C5] text-xs font-black flex items-center justify-center cursor-pointer transition-colors"
                  >
                    →
                  </button>

                  <div className="flex items-center gap-2">
                    <h3 className="text-sm sm:text-base font-black text-[#1F0B0C]">{monthTitle}</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const n = new Date();
                        setViewYear(n.getFullYear());
                        setViewMonth(n.getMonth());
                        setSelectedDay(null);
                      }}
                      className="px-2 py-0.5 rounded-md border border-[#8A0A0A]/40 text-[#8A0A0A] hover:bg-[#8A0A0A] hover:text-white text-[10px] font-black cursor-pointer transition-colors"
                    >
                      اليوم
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label="الشهر التالي"
                    className="touch-press w-8 h-8 rounded-lg bg-[#F3ECE4] hover:bg-[#8A0A0A] text-[#3B2323] hover:text-white border border-[#DED2C5] text-xs font-black flex items-center justify-center cursor-pointer transition-colors"
                  >
                    ←
                  </button>
                </div>

                {/* Printed Weekday Headers */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS_AR.map((wd) => (
                    <div
                      key={wd}
                      className="text-[10px] sm:text-[11px] font-black text-[#735B5B] py-1"
                    >
                      {wd}
                    </div>
                  ))}
                </div>

                {/* Printed Paper Day Cells */}
                <div className="grid grid-cols-7 gap-1">
                  {calendarCells.map((day, idx) => {
                    if (day === null) {
                      return <div key={`empty_${idx}`} className="h-11 sm:h-12" />;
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
                        className={`h-11 sm:h-12 rounded-xl flex flex-col items-center justify-center relative text-xs sm:text-sm font-black transition-all cursor-pointer border ${
                          isSelected
                            ? 'bg-[#8A0A0A] text-[#FAF6F0] border-[#6E0508] shadow-[0_6px_14px_rgba(138,10,10,0.28)]'
                            : hasEvents
                              ? 'bg-[#FDF0EE] text-[#6E0508] border-[#E7B7B2] hover:border-[#8A0A0A]'
                              : isToday
                                ? 'bg-[#FFFDF9] text-[#8A0A0A] border-2 border-[#D90D0D]'
                                : 'bg-[#FAF6F0]/60 text-[#2E1B1B] border-[#ECE3D9] hover:border-[#CBBDB0] hover:bg-[#F4ECE3]'
                        }`}
                      >
                        <span>{day}</span>
                        {hasEvents && (
                          <span
                            className={`px-1 min-w-[15px] h-[14px] rounded-full text-[9px] leading-[14px] font-black mt-0.5 ${
                              isSelected
                                ? 'bg-[#FAF6F0] text-[#8A0A0A]'
                                : 'bg-[#D90D0D] text-white'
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

              {/* Left Column: Ruled Notebook Agenda Sheet */}
              <div
                className="lg:col-span-6 rounded-2xl border border-[#E2D7CB] border-r-4 border-r-[#D90D0D]/55 p-3.5 sm:p-4 space-y-3 shadow-[0_4px_14px_rgba(42,3,6,0.06)]"
                style={{
                  backgroundColor: '#FFFDF9',
                  backgroundImage:
                    'repeating-linear-gradient(to bottom, transparent, transparent 31px, rgba(138, 10, 10, 0.055) 32px)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-dashed border-[#E2D7CB]">
                  <h3 className="text-sm sm:text-base font-black text-[#1F0B0C]">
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
                        className="px-2.5 py-1 rounded-lg bg-[#F3ECE4] hover:bg-[#8A0A0A] border border-[#DED2C5] text-[11px] font-black text-[#3B2323] hover:text-white cursor-pointer transition-colors"
                      >
                        {showAllSchedule
                          ? `القادمة فقط (${upcomingEvents.length})`
                          : `كل الجدول (${filteredEvents.length})`}
                      </button>
                    )}
                    {selectedDay && (
                      <button
                        type="button"
                        onClick={() => setSelectedDay(null)}
                        className="px-2.5 py-1 rounded-lg bg-[#FDF0EE] border border-[#E7B7B2] text-[11px] font-black text-[#8A0A0A] hover:bg-[#8A0A0A] hover:text-white cursor-pointer transition-colors"
                      >
                        عرض كل الأحداث
                      </button>
                    )}
                  </div>
                </div>

                {displayedEvents.length === 0 ? (
                  <div className="rounded-xl bg-[#FAF6F0]/90 border border-dashed border-[#D7C9BA] p-6 text-center space-y-1.5">
                    <p className="text-sm font-black text-[#1F0B0C]">
                      {selectedDay ? 'لا توجد أحداث في هذا اليوم' : 'لا توجد أحداث قادمة حالياً'}
                    </p>
                    <p className="text-xs text-[#6B5454]">
                      عند إضافة الإدارة أي مواعيد امتحانات أو مراجعات ستظهر هنا للجميع تلقائياً.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[345px] overflow-y-auto no-scrollbar">
                    {displayedEvents.map((ev) => {
                      const meta = CALENDAR_CATEGORY_META[ev.category] || CALENDAR_CATEGORY_META.general;
                      const daysBadge = getDaysLeftBadge(ev.date);
                      const timeAr = formatEventTimeAr(ev.time);

                      return (
                        <div
                          key={ev.id}
                          className="bg-[#FAF6F0]/95 border border-[#E4DACF] border-r-[3px] border-r-[#D90D0D] rounded-xl p-3 space-y-1.5 shadow-[0_2px_6px_rgba(42,3,6,0.04)]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-full bg-[#FDF0EE] border border-[#E7B7B2] text-[10px] font-black text-[#8A0A0A]">
                                {meta.emoji} {meta.label}
                              </span>
                              {ev.subjectTitle && (
                                <span className="px-2 py-0.5 rounded-full bg-[#EFE8DF] text-[10px] font-bold text-[#533D3D]">
                                  {ev.subjectTitle}
                                </span>
                              )}
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-[#8A0A0A] text-[#FAF6F0] text-[10px] font-black">
                              {daysBadge}
                            </span>
                          </div>

                          <h4 className="text-sm font-black text-[#1F0B0C] leading-snug">
                            {ev.title}
                          </h4>

                          {ev.description && (
                            <p className="text-xs text-[#4E3838] leading-relaxed font-medium">
                              {ev.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-dashed border-[#E6DDD3] text-[11px] font-bold text-[#6B5454]">
                            <span>
                              📆 {formatEventDateAr(ev.date)}
                              {timeAr ? ` • ⏰ ${timeAr}` : ''}
                            </span>
                            {ev.link && (
                              <a
                                href={ev.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-0.5 rounded-full bg-[#8A0A0A] text-white text-[10px] font-black hover:bg-[#D90D0D] transition-colors"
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
      </div>
    </div>
  );
};

export default CalendarModal;
