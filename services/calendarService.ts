import { CalendarEventCategory, CalendarEventItem } from '../types';
import { loadAppState, saveAppState, supabaseEnabled } from './supabaseService';

const CALENDAR_KEY = 'calendar_events_v1';
const LOCAL_STORAGE_KEY = 'exam_calendar_events_v2';

const QUIZ2_DESC =
  'أونلاين من 6:00 مساءً إلى 11:00 مساءً • مدة الحل: 20 دقيقة (الفرقة الثالثة - إدارة المشروعات الصناعية)';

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
    return keyA.localeCompare(keyB);
  });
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

export function loadLocalCalendarEvents(): CalendarEventItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return sortCalendarEvents(DEFAULT_CALENDAR_EVENTS);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? sortCalendarEvents(parsed) : sortCalendarEvents(DEFAULT_CALENDAR_EVENTS);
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

export async function fetchCalendarEvents(): Promise<CalendarEventItem[]> {
  if (!supabaseEnabled) return loadLocalCalendarEvents();
  const remote = await loadAppState<CalendarEventItem[]>(CALENDAR_KEY);
  if (Array.isArray(remote) && remote.length > 0) {
    const sorted = sortCalendarEvents(remote);
    saveLocalCalendarEvents(sorted);
    return sorted;
  }
  return loadLocalCalendarEvents();
}

export async function saveCalendarEvents(events: CalendarEventItem[]): Promise<CalendarEventItem[]> {
  const sorted = sortCalendarEvents(events);
  saveLocalCalendarEvents(sorted);
  if (supabaseEnabled) {
    await saveAppState(CALENDAR_KEY, sorted);
  }
  return sorted;
}
