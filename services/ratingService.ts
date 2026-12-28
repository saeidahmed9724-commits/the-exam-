import { supabase } from './supabaseService';

/** How long a student goes without being asked again after rating. */
export const RATING_COOLDOWN_DAYS = 30;
const COOLDOWN_MS = RATING_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

/** Local copy so a student who just rated never sees the ask again on this device. */
const LOCAL_RATED_KEY = 'exam_site_rating_v1';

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

function isCoolingDown(sinceIso: string | null | undefined): boolean {
  if (!sinceIso) return false;
  const ts = new Date(sinceIso).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < COOLDOWN_MS;
}

/** The stars saved on this device, or null when there is none. */
export function loadLocalRating(): { stars: number; at: string } | null {
  try {
    const raw = localStorage.getItem(LOCAL_RATED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const stars = Number(parsed?.stars);
    if (!Number.isFinite(stars) || stars < 1 || stars > 5) return null;
    return { stars, at: typeof parsed?.at === 'string' ? parsed.at : '' };
  } catch {
    return null;
  }
}

/** True while the local rating is still inside its 30-day window. */
export function localRatingCoolingDown(): boolean {
  const local = loadLocalRating();
  return Boolean(local && isCoolingDown(local.at));
}

export function saveLocalRating(stars: number): void {
  try {
    localStorage.setItem(LOCAL_RATED_KEY, JSON.stringify({ stars, at: new Date().toISOString() }));
  } catch {
    /* ignore */
  }
}

/**
 * Server truth: has this student rated recently? `due` is true when they either
 * never rated or their last rating is older than 30 days, so the ask may show.
 */
export async function fetchMyRating(
  studentId: string | null | undefined
): Promise<{ rated: boolean; due: boolean; stars?: number }> {
  if (!supabase || !studentId) return { rated: false, due: false };
  try {
    const { data, error } = await supabase.rpc('my_site_rating', { p_student_id: studentId });
    if (error) {
      console.warn('my_site_rating failed', error.message);
      return { rated: false, due: false };
    }
    const payload = (data ?? {}) as { rated?: boolean; stars?: number; updated_at?: string };
    const rated = Boolean(payload.rated);
    return { rated, due: !rated || !isCoolingDown(payload.updated_at), stars: payload.stars };
  } catch (e) {
    console.warn('my_site_rating error', e);
    return { rated: false, due: false };
  }
}

export async function submitSiteRating(
  studentId: string | null | undefined,
  stars: number,
  comment: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'قاعدة البيانات مش متظبطة' };
  if (!studentId) return { ok: false, error: 'مش عارفين مين الطالب، اعمل تحديث للصفحة وجرب تاني' };
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    return { ok: false, error: 'اختار عدد النجوم الأول' };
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
        return { ok: false, error: 'مش لاقيين حسابك، اعمل تحديث للصفحة وجرب تاني' };
      }
      return { ok: false, error: 'التقييم مترحلش، جرب تاني' };
    }
    saveLocalRating(Math.round(stars));
    return { ok: true };
  } catch (e) {
    console.warn('submit_site_rating error', e);
    return { ok: false, error: 'التقييم مترحلش، جرب تاني' };
  }
}

/** Private dashboard: all ratings + average, behind the registrations key. */
export async function fetchSiteRatings(
  key: string
): Promise<{ data?: SiteRatingsPayload; error?: string }> {
  if (!supabase) return { error: 'قاعدة البيانات مش متظبطة' };
  try {
    const { data, error } = await supabase.rpc('admin_ratings', { p_key: key });
    if (error) {
      const msg = error.message || '';
      if (msg.includes('unauthorized')) return { error: 'الرابط مش صح' };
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
    return { error: 'مش عارفين نجيب التقييمات دلوقتي' };
  }
}
