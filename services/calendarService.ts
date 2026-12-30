import { CalendarEventCategory, CalendarEventItem } from '../types';
import { loadAppState, saveAppState, supabaseEnabled } from './supabaseService';

const CALENDAR_KEY = 'calendar_events_v1';
const LOCAL_STORAGE_KEY = 'exam_calendar_events_v2';
const KAFAA_SEED_MARKER_KEY = 'calendar_seed_kafaa_2026_12_v1';

const QUIZ2_DESC =
  'أونلاين من 6:00 مساءً إلى 11:00 مساءً • مدة الحل: 20 دقيقة (الفرقة الثالثة - إدارة المشروعات الصناعية)';

const BANKS_BRANCH = 'الفرقة الثالثة — إدارة البنوك وأسواق المال';
const PROJECTS_BRANCH = 'الفرقة الثالثة — إدارة المشروعات الصناعية';

type KafaaSeedRow = [
  id: string,
  date: string,
  time: string,
  endTimeLabel: string,
  subject: string,
  lecturer: string,
  hall: string,
  branch: string,
];

const KAFAA_ROWS: KafaaSeedRow[] = [
  // ==================== إدارة البنوك وأسواق المال (قاعة ٣) ====================
  // السبت 2026/12/19
  ['kafaa_banks_1219_1000', '2026-12-19', '10:00', '11:00 ص', 'مبادئ الاقتصاد الكلي', 'ا.م.د/ جهاد أحمد', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1219_1100', '2026-12-19', '11:00', '12:00 م', 'مبادئ الاقتصاد الكلي', 'ا.م.د/ جهاد أحمد', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1219_1200', '2026-12-19', '12:00', '01:00 م', 'مبادئ الاستثمار', 'د/ نعمة علواني', 'قاعة ٣', BANKS_BRANCH],
  // الأحد 2026/12/20
  ['kafaa_banks_1220_1100', '2026-12-20', '11:00', '12:00 م', 'مبادئ الاقتصاد الكلي', 'أ/ محمد رمضان', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1220_1200', '2026-12-20', '12:00', '01:00 م', 'مبادئ الاستثمار', 'أ/ دعاء عبدالمقصود', 'قاعة ٣', BANKS_BRANCH],
  // الإثنين 2026/12/21
  ['kafaa_banks_1221_1000', '2026-12-21', '10:00', '11:00 ص', 'التأمين وإدارة المخاطر', 'ا.م.د/ محمد خلف', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1221_1100', '2026-12-21', '11:00', '12:00 م', 'التأمين وإدارة المخاطر', 'ا.م.د/ محمد خلف', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1221_1200', '2026-12-21', '12:00', '01:00 م', 'مبادئ الاستثمار', 'أ/ دعاء عبدالمقصود', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1221_1300', '2026-12-21', '13:00', '02:00 م', 'المحاسبة المتوسطة (١)', 'د/ محمد حمودة', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1221_1400', '2026-12-21', '14:00', '03:00 م', 'المحاسبة المتوسطة (١)', 'د/ محمد حمودة', 'قاعة ٣', BANKS_BRANCH],
  // الثلاثاء 2026/12/22
  ['kafaa_banks_1222_1000', '2026-12-22', '10:00', '11:00 ص', 'المحاسبة المتوسطة (١)', 'أ/ تسنيم يسرى', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1222_1100', '2026-12-22', '11:00', '12:00 م', 'المحاسبة المتوسطة (١)', 'أ/ تسنيم يسرى', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1222_1300', '2026-12-22', '13:00', '02:00 م', 'مبادئ الاقتصاد الكلي', 'أ/ محمد رمضان', 'قاعة ٣', BANKS_BRANCH],
  // الأربعاء 2026/12/23
  ['kafaa_banks_1223_1100', '2026-12-23', '11:00', '12:00 م', 'مبادئ الاستثمار', 'د/ نعمة علواني', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1223_1200', '2026-12-23', '12:00', '01:00 م', 'التأمين وإدارة المخاطر', 'ا.م.د/ محمد خلف', 'قاعة ٣', BANKS_BRANCH],
  ['kafaa_banks_1223_1300', '2026-12-23', '13:00', '02:00 م', 'التأمين وإدارة المخاطر', 'ا.م.د/ محمد خلف', 'قاعة ٣', BANKS_BRANCH],

  // ==================== إدارة المشروعات الصناعية (قاعة ١) ====================
  // السبت 2026/12/19
  ['kafaa_proj_1219_1100', '2026-12-19', '11:00', '12:00 م', 'نظم التكاليف', 'د/ يوسف صلاح', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1219_1200', '2026-12-19', '12:00', '01:00 م', 'مبادئ الاقتصاد الكلي', 'ا.م.د/ جهاد أحمد', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1219_1300', '2026-12-19', '13:00', '02:00 م', 'مبادئ الاقتصاد الكلي', 'ا.م.د/ جهاد أحمد', 'قاعة ١', PROJECTS_BRANCH],
  // الأحد 2026/12/20
  ['kafaa_proj_1220_1000', '2026-12-20', '10:00', '11:00 ص', 'نظم التكاليف', 'أ/ تسنيم يسرى', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1220_1100', '2026-12-20', '11:00', '12:00 م', 'مبادئ الاستثمار', 'د/ أحمد فوزي', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1220_1200', '2026-12-20', '12:00', '01:00 م', 'مبادئ الاقتصاد الكلي', 'أ/ محمد رمضان', 'قاعة ١', PROJECTS_BRANCH],
  // الإثنين 2026/12/21
  ['kafaa_proj_1221_1000', '2026-12-21', '10:00', '11:00 ص', 'مبادئ الاستثمار', 'أ/ دعاء عبدالمقصود', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1221_1100', '2026-12-21', '11:00', '12:00 م', 'نظم التكاليف', 'أ/ تسنيم يسرى', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1221_1200', '2026-12-21', '12:00', '01:00 م', 'التأمين وإدارة المخاطر', 'ا.م.د/ محمد خلف', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1221_1300', '2026-12-21', '13:00', '02:00 م', 'التأمين وإدارة المخاطر', 'ا.م.د/ محمد خلف', 'قاعة ١', PROJECTS_BRANCH],
  // الثلاثاء 2026/12/22
  ['kafaa_proj_1222_1000', '2026-12-22', '10:00', '11:00 ص', 'مبادئ الاستثمار', 'أ/ دعاء عبدالمقصود', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1222_1100', '2026-12-22', '11:00', '12:00 م', 'نظم التكاليف', 'د/ يوسف صلاح', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1222_1200', '2026-12-22', '12:00', '01:00 م', 'مبادئ الاقتصاد الكلي', 'أ/ محمد رمضان', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1222_1300', '2026-12-22', '13:00', '02:00 م', 'أخلاقيات الأعمال والحوكمة', 'ا.م.د/ إيهاب أبو المجد', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1222_1400', '2026-12-22', '14:00', '03:00 م', 'أخلاقيات الأعمال والحوكمة', 'ا.م.د/ إيهاب أبو المجد', 'قاعة ١', PROJECTS_BRANCH],
  // الأربعاء 2026/12/23
  ['kafaa_proj_1223_0900', '2026-12-23', '09:00', '10:00 ص', 'التأمين وإدارة المخاطر', 'ا.م.د/ محمد خلف', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1223_1000', '2026-12-23', '10:00', '11:00 ص', 'التأمين وإدارة المخاطر', 'ا.م.د/ محمد خلف', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1223_1100', '2026-12-23', '11:00', '12:00 م', 'مبادئ الاستثمار', 'د/ أحمد فوزي', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1223_1300', '2026-12-23', '13:00', '02:00 م', 'أخلاقيات الأعمال والحوكمة', 'ا.م.د/ إيهاب أبو المجد', 'قاعة ١', PROJECTS_BRANCH],
  ['kafaa_proj_1223_1400', '2026-12-23', '14:00', '03:00 م', 'أخلاقيات الأعمال والحوكمة', 'ا.م.د/ إيهاب أبو المجد', 'قاعة ١', PROJECTS_BRANCH],
];

function buildKafaaEvents(): CalendarEventItem[] {
  return KAFAA_ROWS.map(([id, date, time, endLabel, subject, lecturer, hall, branch]) => ({
    id,
    title: `رفع كفاءة: ${subject}`,
    date,
    time,
    category: 'revision',
    subjectTitle: branch,
    description: `${lecturer} • ${hall} • من ${formatEventTimeAr(time)} إلى ${endLabel}`,
    createdAt: '2026-12-16T14:50:00.000Z',
  }));
}

export const DEFAULT_CALENDAR_EVENTS: CalendarEventItem[] = [
  {
    id: 'quiz2_2026_12_12',
    title: 'Quiz 2: أخلاقيات الأعمال والحوكمة',
    date: '2026-12-12',
    time: '18:00',
    category: 'exam',
    subjectTitle: 'الفرقة الثالثة — إدارة المشروعات الصناعية',
    description: QUIZ2_DESC,
    createdAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'quiz2_2026_12_13',
    title: 'Quiz 2: نظم التكاليف',
    date: '2026-12-13',
    time: '18:00',
    category: 'exam',
    subjectTitle: 'الفرقة الثالثة — إدارة المشروعات الصناعية',
    description: QUIZ2_DESC,
    createdAt: '2026-12-13T00:00:00.000Z',
  },
  {
    id: 'quiz2_2026_12_14',
    title: 'Quiz 2: مبادئ الاستثمار',
    date: '2026-12-14',
    time: '18:00',
    category: 'exam',
    subjectTitle: 'الفرقة الثالثة — إدارة المشروعات الصناعية',
    description: QUIZ2_DESC,
    createdAt: '2026-12-14T00:00:00.000Z',
  },
  {
    id: 'quiz2_2026_12_15',
    title: 'Quiz 2: مبادئ الاقتصاد الكلي',
    date: '2026-12-15',
    time: '18:00',
    category: 'exam',
    subjectTitle: 'الفرقة الثالثة — إدارة المشروعات الصناعية',
    description: QUIZ2_DESC,
    createdAt: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'quiz2_2026_12_16',
    title: 'Quiz 2: التأمين وإدارة المخاطر (آخر كويز)',
    date: '2026-12-16',
    time: '18:00',
    category: 'exam',
    subjectTitle: 'الفرقة الثالثة — إدارة المشروعات الصناعية',
    description: QUIZ2_DESC,
    createdAt: '2026-12-15T00:00:00.000Z',
  },
  ...buildKafaaEvents(),
];

export const CALENDAR_CATEGORY_META: Record<
  CalendarEventCategory,
  { label: string; emoji: string }
> = {
  exam: { label: 'امتحان', emoji: '📝' },
  revision: { label: 'مراجعة', emoji: '📚' },
  live: { label: 'بث مباشر', emoji: '🔴' },
  deadline: { label: 'موعد مهم', emoji: '⏰' },
  general: { label: 'حدث عام', emoji: '📢' },
};

export function getTodayYYYYMMDD(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function sortCalendarEvents(events: CalendarEventItem[]): CalendarEventItem[] {
  return [...events].sort((a, b) => {
    const keyA = `${a.date}T${a.time || '23:59'}`;
    const keyB = `${b.date}T${b.time || '23:59'}`;
    const byTime = keyA.localeCompare(keyB);
    if (byTime !== 0) return byTime;
    // Same day and same time: order by id so the "nearest event" is always the
    // same one for the calendar header and the home tile, never list order.
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

/**
 * The single "nearest upcoming event" rule used by the calendar header and the
 * home «الحدث القادم» tile, so both always name the same event.
 */
/** How long an event is assumed to run when it has no explicit end time. */
export const DEFAULT_EVENT_DURATION_MINUTES = 120;

/** An event counts as passed only after its end (or start + default duration). */
export function isEventPassed(e: CalendarEventItem, now: number = Date.now()): boolean {
  const start = new Date(`${e.date}T${(e.time || '00:00').slice(0, 5)}:00`).getTime();
  if (!Number.isFinite(start)) return false;
  const end = e.endTime
    ? new Date(`${e.date}T${e.endTime.slice(0, 5)}:00`).getTime()
    : start + DEFAULT_EVENT_DURATION_MINUTES * 60000;
  return Number.isFinite(end) ? end < now : false;
}

export function dropPassedEvents(
  events: CalendarEventItem[],
  now: number = Date.now()
): CalendarEventItem[] {
  return events.filter((e) => !isEventPassed(e, now));
}

/**
 * Asks the server to drop passed events from calendar_events_v1 so the
 * calendar self-cleans. Fire-and-forget: the UI never waits on it.
 */
export function requestCalendarCleanup(): void {
  try {
    void fetch('/api/calendar-cleanup', { method: 'POST' }).catch(() => {});
  } catch {
    /* offline: nothing to do */
  }
}

export function getNearestUpcomingEvent(events: CalendarEventItem[]): CalendarEventItem | null {
  return getUpcomingCalendarEvents(events)[0] || null;
}

export function getUpcomingCalendarEvents(events: CalendarEventItem[]): CalendarEventItem[] {
  const today = getTodayYYYYMMDD();
  return sortCalendarEvents(events).filter((e) => e.date >= today);
}

export function formatEventTimeAr(time?: string): string {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) return '';
  const [hStr, mStr] = time.split(':');
  let h = parseInt(hStr, 10);
  const suffix = h >= 12 ? 'م' : 'ص';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return `${h}:${mStr} ${suffix}`;
}

export function formatEventDateAr(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('ar-EG', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
  });
}

export function getDaysLeftBadge(dateStr: string): string {
  const today = getTodayYYYYMMDD();
  if (dateStr === today) return 'اليوم 🔥';
  const [y1, m1, d1] = today.split('-').map(Number);
  const [y2, m2, d2] = dateStr.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  const diffDays = Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return 'بكرة';
  if (diffDays === 2) return 'بعد يومين';
  if (diffDays > 2 && diffDays <= 10) return `بعد ${diffDays} أيام`;
  if (diffDays > 10) return `بعد ${diffDays} يوم`;
  return 'انتهى';
}

function markKafaaSeedDone(): void {
  try {
    localStorage.setItem(KAFAA_SEED_MARKER_KEY, '1');
  } catch {
    /* ignore */
  }
}

function buildMergedWithKafaa(existing: CalendarEventItem[]): CalendarEventItem[] {
  const existingIds = new Set(existing.map((e) => e.id));
  const additions = buildKafaaEvents().filter((e) => !existingIds.has(e.id));
  return sortCalendarEvents([...existing, ...additions]);
}

function mergeKafaaScheduleOnce(existing: CalendarEventItem[]): {
  merged: CalendarEventItem[];
  changed: boolean;
} {
  try {
    if (localStorage.getItem(KAFAA_SEED_MARKER_KEY) === '1') {
      return { merged: sortCalendarEvents(existing), changed: false };
    }
  } catch {
    /* ignore */
  }
  const hasAnyKafaa = existing.some((e) => e.id.startsWith('kafaa_'));
  markKafaaSeedDone();
  if (hasAnyKafaa) {
    return { merged: sortCalendarEvents(existing), changed: false };
  }
  const merged = buildMergedWithKafaa(existing);
  return {
    merged,
    changed: merged.length !== existing.length,
  };
}

export function loadLocalCalendarEvents(): CalendarEventItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return sortCalendarEvents(DEFAULT_CALENDAR_EVENTS);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return sortCalendarEvents(DEFAULT_CALENDAR_EVENTS);
    const { merged, changed } = mergeKafaaScheduleOnce(parsed);
    if (changed) saveLocalCalendarEvents(merged);
    return merged;
  } catch {
    return sortCalendarEvents(DEFAULT_CALENDAR_EVENTS);
  }
}

export function saveLocalCalendarEvents(events: CalendarEventItem[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sortCalendarEvents(events)));
  } catch {
    /* ignore */
  }
}

function finalizeCalendar(events: CalendarEventItem[]): CalendarEventItem[] {
  const cleaned = dropPassedEvents(events);
  if (cleaned.length !== events.length) {
    saveLocalCalendarEvents(cleaned);
    requestCalendarCleanup();
  }
  return cleaned;
}

export async function fetchCalendarEvents(): Promise<CalendarEventItem[]> {
  if (!supabaseEnabled) return loadLocalCalendarEvents();
  const remote = await loadAppState<CalendarEventItem[]>(CALENDAR_KEY);
  if (Array.isArray(remote) && remote.length > 0) {
    const remoteHasKafaa = remote.some((e) => e.id.startsWith('kafaa_'));
    if (remoteHasKafaa) {
      const sorted = finalizeCalendar(sortCalendarEvents(remote));
      markKafaaSeedDone();
      return sorted;
    }
    const remoteSeeded = await loadAppState<boolean>(KAFAA_SEED_MARKER_KEY);
    if (remoteSeeded === true) {
      const sorted = sortCalendarEvents(remote);
      saveLocalCalendarEvents(sorted);
      markKafaaSeedDone();
      return sorted;
    }
    const merged = finalizeCalendar(buildMergedWithKafaa(remote));
    markKafaaSeedDone();
    void saveAppState(CALENDAR_KEY, merged);
    void saveAppState(KAFAA_SEED_MARKER_KEY, true);
    return merged;
  }
  return finalizeCalendar(loadLocalCalendarEvents());
}

export async function saveCalendarEvents(events: CalendarEventItem[]): Promise<CalendarEventItem[]> {
  markKafaaSeedDone();
  const sorted = sortCalendarEvents(events);
  saveLocalCalendarEvents(sorted);
  if (supabaseEnabled) {
    await saveAppState(CALENDAR_KEY, sorted);
    await saveAppState(KAFAA_SEED_MARKER_KEY, true);
  }
  return sorted;
}
