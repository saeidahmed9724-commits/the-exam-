import { supabase } from './supabaseService';

/** Ask again after this many finished exams since the last rating. */
export const EXAMS_PER_ASK = 10;

const COUNTER_KEY = 'exam_site_rating_exams_v1';
const RATED_KEY = 'exam_site_rating_v1';

export interface SiteRatingItem {
  name: string;
  committee: string;
  stars: number;
  comment: string;
  created_at: string;
  updated_at: string;
}

export interface SiteRatingsPayload {
  total: number;
  avg: number | null;
  distribution: { stars: number; count: number }[];
  ratings: SiteRatingItem[];
}

function readNumber(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

/** Counts one finished exam and returns the running total since the last rating. */
export function bumpExamCounter(): number {
  const next = readNumber(COUNTER_KEY) + 1;
  try {
    localStorage.setItem(COUNTER_KEY, String(next));
  } catch {
    /* ignore */
  }
  return next;
}

export function resetExamCounter(): void {
  try {
    localStorage.setItem(COUNTER_KEY, '0');
  } catch {
    /* ignore */
  }
}

export function examsSinceRating(): number {
  return readNumber(COUNTER_KEY);
}

export function saveLocalRating(stars: number): void {
  try {
    localStorage.setItem(RATED_KEY, JSON.stringify({ stars, at: new Date().toISOString() }));
  } catch {
    /* ignore */
  }
}

/** Server side of the rating: who rated, and the aggregate for the dashboard. */
export async function hasRated(studentId: string | null | undefined): Promise<boolean> {
  if (!supabase || !studentId) return false;
  try {
    const { data, error } = await supabase.rpc('my_site_rating', { p_student_id: studentId });
    if (error) return false;
    return Boolean((data as { rated?: boolean } | null)?.rated);
  } catch {
    return false;
  }
}

/** How many times this student has opened the site (the count the admin panel shows). */
export async function fetchSigninCount(studentId: string | null | undefined): Promise<number> {
  if (!studentId) return 0;
  try {
    const response = await fetch('/api/visit?student_id=' + encodeURIComponent(studentId), {
      headers: { accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) return 0;
    const data = (await response.json()) as { visits?: number | null } | null;
    const visits = Number(data?.visits);
    return Number.isFinite(visits) && visits > 0 ? Math.floor(visits) : 0;
  } catch {
    return 0;
  }
}

export async function submitSiteRating(
  studentId: string | null | undefined,
  stars: number,
  comment: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: '\u0642\u0627\u0639\u062f\u0629 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0645\u0634 \u0645\u062a\u0638\u0628\u0637\u0629' };
  if (!studentId) return { ok: false, error: '\u0645\u0634 \u0639\u0627\u0631\u0641\u064a\u0646 \u0645\u064a\u0646 \u0627\u0644\u0637\u0627\u0644\u0628\u060c \u0627\u0639\u0645\u0644 \u062a\u062d\u062f\u064a\u062b \u0644\u0644\u0635\u0641\u062d\u0629 \u0648\u062c\u0631\u0628 \u062a\u0627\u0646\u064a' };
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    return { ok: false, error: '\u0627\u062e\u062a\u0627\u0631 \u0639\u062f\u062f \u0627\u0644\u0646\u062c\u0648\u0645 \u0627\u0644\u0623\u0648\u0644' };
  }
  try {
    const { error } = await supabase.rpc('submit_site_rating', {
      p_student_id: studentId,
      p_stars: Math.round(stars),
      p_comment: comment.slice(0, 600),
    });
    if (error) {
      const msg = error.message || '';
      if (msg.includes('unknown_student')) {
        return { ok: false, error: '\u0645\u0634 \u0644\u0627\u0642\u064a\u064a\u0646 \u062d\u0633\u0627\u0628\u0643\u060c \u0627\u0639\u0645\u0644 \u062a\u062d\u062f\u064a\u062b \u0644\u0644\u0635\u0641\u062d\u0629 \u0648\u062c\u0631\u0628 \u062a\u0627\u0646\u064a' };
      }
      return { ok: false, error: '\u0627\u0644\u062a\u0642\u064a\u064a\u0645 \u0645\u062a\u0631\u062d\u0644\u0634\u060c \u062c\u0631\u0628 \u062a\u0627\u0646\u064a' };
    }
    saveLocalRating(Math.round(stars));
    resetExamCounter();
    return { ok: true };
  } catch (e) {
    console.warn('submit_site_rating error', e);
    return { ok: false, error: '\u0627\u0644\u062a\u0642\u064a\u064a\u0645 \u0645\u062a\u0631\u062d\u0644\u0634\u060c \u062c\u0631\u0628 \u062a\u0627\u0646\u064a' };
  }
}

/** Private dashboard: all ratings + average, behind the registrations key. */
export async function fetchSiteRatings(
  key: string
): Promise<{ data?: SiteRatingsPayload; error?: string }> {
  if (!supabase) return { error: '\u0642\u0627\u0639\u062f\u0629 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0645\u0634 \u0645\u062a\u0638\u0628\u0637\u0629' };
  try {
    const { data, error } = await supabase.rpc('admin_ratings', { p_key: key });
    if (error) {
      const msg = error.message || '';
      if (msg.includes('unauthorized')) return { error: '\u0627\u0644\u0631\u0627\u0628\u0637 \u0645\u0634 \u0635\u062d' };
      return { error: msg };
    }
    const payload = (data ?? {}) as Partial<SiteRatingsPayload>;
    return {
      data: {
        total: Number(payload.total ?? 0),
        avg: payload.avg === null || payload.avg === undefined ? null : Number(payload.avg),
        distribution: Array.isArray(payload.distribution) ? payload.distribution : [],
        ratings: Array.isArray(payload.ratings) ? payload.ratings : [],
      },
    };
  } catch (e) {
    console.warn('admin_ratings error', e);
    return { error: '\u0645\u0634 \u0639\u0627\u0631\u0641\u064a\u0646 \u0646\u062c\u064a\u0628 \u0627\u0644\u062a\u0642\u064a\u064a\u0645\u0627\u062a \u062f\u0644\u0648\u0642\u062a\u064a' };
  }
}
