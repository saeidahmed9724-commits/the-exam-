import React, { useMemo, useState } from 'react';
import { CalendarEventCategory, CalendarEventItem, Grade3Branch } from '../types';
import {
  CALENDAR_CATEGORY_META,
  formatEventDateAr,
  formatEventTimeAr,
  getDaysLeftBadge,
  getTodayYYYYMMDD,
  getUpcomingCalendarEvents,, getNearestUpcomingEvent } from '../services/calendarService';

interface CalendarModalProps {
  events: CalendarEventItem[];
  onClose: () => void;
  initialBranch?: Grade3Branch | null;
}

const WEEKDAYS_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const BINDER_PUNCHES = [0, 1, 2, 3, 4, 5, 6];

function toYYYYMMDD(year: number, monthZeroBased: number, day: number): string {
  return `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

type CalendarBranchFilter = 'ALL' | 'BANKS' | 'PROJECTS' | 'EXAMS';

const TabSvgIcon: React.FC<{ kind: CalendarBranchFilter }> = ({ kind }) => {
  const props = {
    xmlns: 'http://www.w3.org/2000/svg',
    width: 15,
    height: 15,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };
  if (kind === 'ALL') {
    return (
      <svg {...props}>
        <rect width="18" height="18" x="3" y="4" rx="2" />
        <line x1="16" x2="16" y1="2" y2="6" />
        <line x1="8" x2="8" y1="2" y2="6" />
        <line x1="3" x2="21" y1="10" y2="10" />
      </svg>
    );
  }
  if (kind === 'BANKS') {
    return (
      <svg {...props}>
        <line x1="3" x2="21" y1="22" y2="22" />
        <line x1="6" x2="6" y1="18" y2="11" />
        <line x1="10" x2="10" y1="18" y2="11" />
        <line x1="14" x2="14" y1="18" y2="11" />
        <line x1="18" x2="18" y1="18" y2="11" />
        <polygon points="12 2 20 7 4 7" />
      </svg>
    );
  }
  if (kind === 'PROJECTS') {
    return (
      <svg {...props}>
        <path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
        <path d="M17 18h1" />
        <path d="M12 18h1" />
        <path d="M7 18h1" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path d="m9 14 2 2 4-4" />
    </svg>
  );
};

const CategorySvgIcon: React.FC<{ category: CalendarEventCategory }> = ({ category }) => {
  const props = {
    xmlns: 'http://www.w3.org/2000/svg',
    width: 12,
    height: 12,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };
  if (category === 'exam') {
    return (
      <svg {...props}>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <path d="m9 15 2 2 4-4" />
      </svg>
    );
  }
  if (category === 'revision') {
    return (
      <svg {...props}>
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </svg>
    );
  }
  if (category === 'live') {
    return (
      <svg {...props}>
        <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
        <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
        <circle cx="12" cy="12" r="2" />
        <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
        <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19" />
      </svg>
    );
  }
  if (category === 'deadline') {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </svg>
  );
};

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

  // Saturday-first month cells
  const calendarCells = useMemo(() => {
    const firstDayJs = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
    const startOffset = (firstDayJs + 1) % 7; // Convert so Saturday=0..Friday=6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const nearestUpcoming = getNearestUpcomingEvent(filteredEvents);
  const nearestInDifferentMonth = useMemo(() => {
    if (!nearestUpcoming) return false;
    const [y, m] = nearestUpcoming.date.split('-').map(Number);
    return y !== viewYear || m - 1 !== viewMonth;
  }, [nearestUpcoming, viewYear, viewMonth]);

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

  const jumpToNearestEvent = () => {
    if (!nearestUpcoming) return;
    const [y, m] = nearestUpcoming.date.split('-').map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    setSelectedDay(nearestUpcoming.date);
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
      className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[115] p-0 sm:p-5 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="مفكرة المواعيد والأحداث"
    >
      {/* Tactile Editorial Paper Planner Stack */}
      <div
        className="relative w-full max-w-4xl pt-2 sm:pt-3 animate-sheet-up sm:animate-card-3d-in motion-reduce:animate-none"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Layered Paper Pages (Desktop Stack Depth) */}
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-x-4 top-4 -bottom-3 rounded-2xl bg-[#CFC4B8] border border-[#B5A89A] shadow-lg rotate-[0.8deg]"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-x-2 top-3.5 -bottom-1.5 rounded-2xl bg-[#E7DED4] border border-[#C9BCB0] shadow-md -rotate-[0.45deg]"
        />

        {/* Primary Archival Ivory Sheet */}
        <div className="relative w-full bg-[#FBF7F1] text-[#1C0809] rounded-t-[26px] sm:rounded-[22px] border border-[#DED2C4] shadow-[0_32px_80px_rgba(0,0,0,0.78)] max-h-[92dvh] flex flex-col overflow-hidden text-right">
          {/* Crimson / Emerald Tear-Off Planner Spine + Brushed Steel Binder Rings */}
          <header className="calendar-planner-header relative bg-gradient-to-b from-[#960A0A] to-[#6E0508] text-[#FBF7F1] px-4 sm:px-6 pt-3 pb-4 border-b-2 border-dashed border-[#470304]/50 shrink-0">
            {/* Precision Binder Rings */}
            <div
              aria-hidden="true"
              className="flex items-center justify-around max-w-xl mx-auto mb-3 px-6"
            >
              {BINDER_PUNCHES.map((ring) => (
                <div key={ring} className="flex flex-col items-center">
                  <span className="w-2.5 h-5 rounded-full bg-gradient-to-b from-[#FFFFFF] via-[#C6BDB4] to-[#635953] border border-[#2D2421]/65 shadow-[0_2px_4px_rgba(0,0,0,0.45)]" />
                  <span className="w-3.5 h-1.5 -mt-1 rounded-full bg-[#240204]/80" />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {/* Today Tear-Off Date Tile */}
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#FBF7F1] text-[#8A0A0A] flex flex-col items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(0,0,0,0.3)] border border-white">
                  <span className="text-[9px] font-black leading-none tracking-tight text-[#8A0A0A]/80">
                    {nowDate.toLocaleDateString('ar-EG', { month: 'short' })}
                  </span>
                  <span className="text-lg sm:text-xl font-black leading-none mt-0.5 tabular-nums">
                    {nowDate.getDate()}
                  </span>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-xl font-black text-white tracking-tight truncate">
                      مفكرة المواعيد والامتحانات
                    </h2>
                    {upcomingEvents.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#2A0306]/55 border border-white/20 text-[10px] font-black text-[#F4F0F0] tabular-nums">
                        {upcomingEvents.length} قادم
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs text-[#F5E6E6] font-bold truncate">
                    {upcomingEvents.length > 0
                      ? `أقرب موعد: ${upcomingEvents[0].title} (${getDaysLeftBadge(upcomingEvents[0].date)})`
                      : 'لا توجد مواعيد قادمة مسجلة حالياً'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="touch-press w-11 h-11 rounded-full bg-[#2A0306]/40 hover:bg-[#FBF7F1] text-white hover:text-[#8A0A0A] border border-white/25 flex items-center justify-center cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label="إغلاق الكالندر"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </header>

          {/* Paper Scroll Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-safe sm:pb-6 space-y-5 bg-[#FBF7F1]">
            {/* Branch Filter Paper Index Tabs */}
            {hasBranches && (
              <div
                className="flex flex-wrap items-center gap-2 border-b border-[#E3D7C9] pb-3.5"
                role="tablist"
                aria-label="تصفية المواعيد حسب الشعبة"
              >
                {(
                  [
                    { id: 'ALL', label: `الكل (${events.length})` },
                    { id: 'BANKS', label: 'البنوك وأسواق المال' },
                    { id: 'PROJECTS', label: 'المشروعات الصناعية' },
                    { id: 'EXAMS', label: 'الكويزات والامتحانات' },
                  ] as { id: CalendarBranchFilter; label: string }[]
                ).map((tab) => {
                  const active = branchFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setBranchFilter(tab.id)}
                      className={`touch-press min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-black transition-colors cursor-pointer border inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A0A0A] ${
                        active
                          ? 'bg-[#8A0A0A] text-[#FBF7F1] border-[#8A0A0A] shadow-[0_4px_12px_rgba(138,10,10,0.22)]'
                          : 'bg-[#F0E8DE] text-[#3F2828] border-[#DFD2C3] hover:bg-[#E6DCD0] hover:text-[#1C0809]'
                      }`}
                    >
                      <TabSvgIcon kind={tab.id} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Open Planner Two-Page Spread */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Right Page: Crisp Printed Monthly Grid */}
              <section className="lg:col-span-6 bg-[#FFFFFF] border border-[#E0D4C6] rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-[0_4px_16px_rgba(42,3,6,0.06)]">
                {/* Month Navigator Bar */}
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-dashed border-[#E2D6C8]">
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    aria-label="الشهر السابق"
                    className="touch-press w-10 h-10 rounded-xl bg-[#F4ECE3] hover:bg-[#8A0A0A] text-[#2E1616] hover:text-white border border-[#DED1C2] flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A0A0A]"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </button>

                  <div className="flex flex-wrap items-center justify-center gap-1.5 min-w-0">
                    <h3 className="text-sm sm:text-base font-black text-[#1C0809] tracking-tight">
                      {monthTitle}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const n = new Date();
                        setViewYear(n.getFullYear());
                        setViewMonth(n.getMonth());
                        setSelectedDay(null);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-[#8A0A0A]/40 text-[#8A0A0A] hover:bg-[#8A0A0A] hover:text-white text-[10px] font-black cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A0A0A]"
                    >
                      اليوم
                    </button>
                    {nearestInDifferentMonth && (
                      <button
                        type="button"
                        onClick={jumpToNearestEvent}
                        className="px-2.5 py-1 rounded-lg bg-[#FDF0EE] border border-[#E2ABA6] text-[#8A0A0A] hover:bg-[#8A0A0A] hover:text-white text-[10px] font-black cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A0A0A]"
                      >
                        أقرب حدث
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label="الشهر التالي"
                    className="touch-press w-10 h-10 rounded-xl bg-[#F4ECE3] hover:bg-[#8A0A0A] text-[#2E1616] hover:text-white border border-[#DED1C2] flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A0A0A]"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                  </button>
                </div>

                {/* Printed Weekday Headers */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS_AR.map((wd) => (
                    <div
                      key={wd}
                      className="text-[10px] sm:text-[11px] font-black text-[#634848] py-1 truncate"
                    >
                      {wd}
                    </div>
                  ))}
                </div>

                {/* Precision Day Grid */}
                <div className="grid grid-cols-7 gap-1.5">
                  {calendarCells.map((day, idx) => {
                    if (day === null) {
                      return <div key={`empty_${idx}`} className="h-11 sm:h-12" aria-hidden="true" />;
                    }
                    const dateStr = toYYYYMMDD(viewYear, viewMonth, day);
                    const dayEvents = eventsByDate.get(dateStr) || [];
                    const isToday = dateStr === todayStr;
                    const isSelected = selectedDay === dateStr;
                    const hasEvents = dayEvents.length > 0;
                    const dotCount = Math.min(3, dayEvents.length);

                    return (
                      <button
                        key={dateStr}
                        type="button"
                        onClick={() => setSelectedDay(isSelected ? null : dateStr)}
                        aria-pressed={isSelected}
                        aria-label={`${formatEventDateAr(dateStr)}${hasEvents ? ` (${dayEvents.length} مواعيد)` : ''}`}
                        className={`min-h-[44px] sm:min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-1 relative text-xs sm:text-sm font-black tabular-nums transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A0A0A] ${
                          isSelected
                            ? 'bg-[#8A0A0A] text-[#FBF7F1] border-[#6E0508] shadow-[0_6px_14px_rgba(138,10,10,0.3)]'
                            : hasEvents
                              ? 'bg-[#FDF1EF] text-[#6E0508] border-[#E3ADA8] hover:border-[#8A0A0A]'
                              : isToday
                                ? 'bg-[#FFFFFF] text-[#8A0A0A] border-2 border-[#D90D0D]'
                                : 'bg-[#FBF7F1]/75 text-[#261212] border-[#ECE2D6] hover:border-[#C9B9A8] hover:bg-[#F3EAE0]'
                        }`}
                      >
                        <span className="leading-none">{day}</span>
                        {hasEvents && (
                          <span className="flex items-center gap-0.5" aria-hidden="true">
                            {Array.from({ length: dotCount }).map((_, dIdx) => (
                              <span
                                key={dIdx}
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isSelected ? 'bg-[#FBF7F1]' : 'bg-[#D90D0D]'
                                }`}
                              />
                            ))}
                            {dayEvents.length > 3 && (
                              <span
                                className={`text-[8px] leading-none font-black ${
                                  isSelected ? 'text-[#FBF7F1]' : 'text-[#8A0A0A]'
                                }`}
                              >
                                +
                              </span>
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Left Page: Ruled Paper Agenda Sheet */}
              <section
                className="calendar-planner-agenda lg:col-span-6 rounded-2xl border border-[#E0D4C6] border-r-4 border-r-[#8A0A0A] p-3.5 sm:p-4 space-y-3 shadow-[0_4px_16px_rgba(42,3,6,0.06)]"
                style={{
                  backgroundColor: '#FFFDF9',
                  backgroundImage:
                    'repeating-linear-gradient(to bottom, transparent, transparent 31px, rgba(138, 10, 10, 0.055) 32px)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-dashed border-[#E2D6C8]">
                  <h3 className="text-sm sm:text-base font-black text-[#1C0809]">
                    {selectedDay
                      ? `أحداث يوم ${formatEventDateAr(selectedDay)}`
                      : showAllSchedule
                        ? `كل الجدول (${filteredEvents.length})`
                        : `الأحداث القادمة (${upcomingEvents.length})`}
                  </h3>
                  <div className="flex items-center gap-2">
                    {!selectedDay && filteredEvents.length > upcomingEvents.length && (
                      <button
                        type="button"
                        onClick={() => setShowAllSchedule((v) => !v)}
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#F3ECE4] hover:bg-[#8A0A0A] border border-[#DDD0C2] text-xs font-black text-[#2E1616] hover:text-white cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A0A0A]"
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
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FDF1EF] border border-[#E3ADA8] text-xs font-black text-[#8A0A0A] hover:bg-[#8A0A0A] hover:text-white cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A0A0A]"
                      >
                        عرض كل الأحداث
                      </button>
                    )}
                  </div>
                </div>

                {displayedEvents.length === 0 ? (
                  <div className="rounded-xl bg-[#FBF7F1] border border-dashed border-[#D5C5B5] p-6 text-center space-y-1.5">
                    <p className="text-sm font-black text-[#1C0809]">
                      {selectedDay ? 'لا توجد أحداث في هذا اليوم' : 'لا توجد أحداث قادمة حالياً'}
                    </p>
                    <p className="text-xs text-[#594242] font-medium leading-relaxed">
                      عند إضافة الإدارة أي مواعيد امتحانات أو مراجعات ستظهر هنا للجميع تلقائياً.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[370px] overflow-y-auto no-scrollbar pr-0.5">
                    {displayedEvents.map((ev) => {
                      const meta = CALENDAR_CATEGORY_META[ev.category] || CALENDAR_CATEGORY_META.general;
                      const daysBadge = getDaysLeftBadge(ev.date);
                      const timeAr = formatEventTimeAr(ev.time);
                      const isTodayEvent = ev.date === todayStr;
                      const parts = ev.date.split('-').map(Number);
                      const evDateObj = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : null;
                      const dayNum = evDateObj ? evDateObj.getDate() : '--';
                      const monthShort = evDateObj
                        ? evDateObj.toLocaleDateString('ar-EG', { month: 'short' })
                        : '';

                      return (
                        <article
                          key={ev.id}
                          className={`rounded-xl border p-3 flex items-start gap-3 transition-colors ${
                            isTodayEvent
                              ? 'bg-[#FDF0EE] border-[#D90D0D]/60 shadow-[0_3px_10px_rgba(217,13,13,0.1)]'
                              : 'bg-[#FBF7F1] border-[#E3D7C9] hover:border-[#CBB9A6]'
                          }`}
                        >
                          {/* Date Stamp Block */}
                          <div
                            className={`w-11 py-1.5 rounded-xl flex flex-col items-center justify-center shrink-0 border text-center ${
                              isTodayEvent
                                ? 'bg-[#8A0A0A] text-[#FBF7F1] border-[#6E0508]'
                                : 'bg-white text-[#8A0A0A] border-[#E3D7C9]'
                            }`}
                            aria-hidden="true"
                          >
                            <span className="text-base font-black leading-none tabular-nums">
                              {dayNum}
                            </span>
                            <span className="text-[9px] font-bold leading-tight mt-0.5 opacity-85">
                              {monthShort}
                            </span>
                          </div>

                          {/* Event Content */}
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="px-2 py-0.5 rounded-full bg-white border border-[#E3ADA8] text-[10px] font-black text-[#8A0A0A] inline-flex items-center gap-1">
                                  <CategorySvgIcon category={ev.category} />
                                  <span>{meta.label}</span>
                                </span>
                                {ev.subjectTitle && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#EFE6DC] text-[10px] font-bold text-[#3F2828] max-w-[180px] truncate">
                                    {ev.subjectTitle}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                                  isTodayEvent
                                    ? 'bg-[#D90D0D] text-white'
                                    : 'bg-[#8A0A0A] text-[#FBF7F1]'
                                }`}
                              >
                                {daysBadge}
                              </span>
                            </div>

                            <h4 className="text-sm font-black text-[#1C0809] leading-snug">
                              {ev.title}
                            </h4>

                            {ev.description && (
                              <p className="text-xs text-[#452F2F] leading-relaxed font-medium">
                                {ev.description}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-dashed border-[#E4D9CC] text-[11px] font-bold text-[#594242]">
                              <div className="flex flex-wrap items-center gap-3">
                                <span className="inline-flex items-center gap-1">
                                  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <rect width="18" height="18" x="3" y="4" rx="2" />
                                    <line x1="16" x2="16" y1="2" y2="6" />
                                    <line x1="8" x2="8" y1="2" y2="6" />
                                    <line x1="3" x2="21" y1="10" y2="10" />
                                  </svg>
                                  <span>{formatEventDateAr(ev.date)}</span>
                                </span>
                                {timeAr && (
                                  <span className="inline-flex items-center gap-1">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                      <circle cx="12" cy="12" r="10" />
                                      <polyline points="12 6 12 12 16 14" />
                                    </svg>
                                    <span>{timeAr}</span>
                                  </span>
                                )}
                              </div>
                              {ev.link && (
                                <a
                                  href={ev.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded-full bg-[#8A0A0A] text-white text-[10px] font-black hover:bg-[#D90D0D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A0A0A]"
                                >
                                  فتح التفاصيل ←
                                </a>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CalendarModal;
