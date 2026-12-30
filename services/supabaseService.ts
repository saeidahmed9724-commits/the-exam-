import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ExamResult, ExamMode, Grade, Subject } from '../types';
import { getSavedAdminToken, clearSavedAdminToken } from './adminAuthService';
import { isTestName } from './testIdentity';

// Values come from Vite env (set in Vercel project settings):
//   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
const env = (import.meta as any).env ?? {};
const SUPABASE_URL: string | undefined = env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY: string | undefined = env.VITE_SUPABASE_ANON_KEY;

export const supabaseEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export function getSupabaseCredentials(): { url: string; anonKey: string } | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  return { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY };
}

export const supabase: SupabaseClient | null = supabaseEnabled
  ? createClient(SUPABASE_URL as string, SUPABASE_ANON_KEY as string, {
      auth: { persistSession: false },
    })
  : null;

/**
 * Keys that ordinary students write directly with the public key.
 * MUST match public.app_state_public_writable() in supabase/001_lockdown_app_state.sql.
 * Every other key is admin-only and goes through /api/state with an admin session token.
 */
const PUBLIC_WRITE_KEYS = new Set(['visitor_telemetry_log_v1', 'challenge_leaderboard_v1']);
const PUBLIC_WRITE_PREFIXES = ['student_profile::', 'challenge_room::', 'challenge_invite::'];

export function isPublicWritableKey(key: string): boolean {
  return PUBLIC_WRITE_KEYS.has(key) || PUBLIC_WRITE_PREFIXES.some((p) => key.startsWith(p));
}

async function adminStateRequest(body: Record<string, unknown>): Promise<boolean> {
  const token = getSavedAdminToken();
  if (!token) return false; // not an admin session: nothing to save remotely
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, token }),
    });
    if (res.status === 401) clearSavedAdminToken();
    if (!res.ok) {
      console.warn('Admin state request failed', body.action, body.key, res.status);
      return false;
    }
    return true;
  } catch (e) {
    console.warn('Admin state request error', body.action, body.key, e);
    return false;
  }
}

/**
 * Shared key/value state (question bank, exam config).
 * Mirrors the localStorage keys the app already uses, so the app keeps
 * working offline and syncs to Supabase whenever it is reachable.
 */
export async function loadAppState<T>(key: string): Promise<T | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('app_state')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error) {
      console.warn('Supabase load error', key, error.message);
      return null;
    }
    if (!data) return null;
    return (data.value as T) ?? null;
  } catch (e) {
    console.warn('Supabase load failed', key, e);
    return null;
  }
}

/** Returns true only when the value was really stored. Callers may ignore the result. */
export async function saveAppState(key: string, value: unknown): Promise<boolean> {
  if (!supabase) return false;
  if (!isPublicWritableKey(key)) {
    return adminStateRequest({ action: 'set', key, value });
  }
  try {
    const { error } = await supabase
      .from('app_state')
      .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) {
      console.warn('Supabase save error', key, error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.warn('Supabase save failed', key, e);
    return false;
  }
}

/** Deletes a key. Always goes through the server (admin only). */
export async function deleteAppState(key: string): Promise<boolean> {
  if (!supabase) return false;
  return adminStateRequest({ action: 'delete', key });
}

export interface ResultMeta {
  studentId?: string | null;
  /** Used only to keep our own test sessions out of the results log. */
  studentName?: string | null;
  grade?: Grade | null;
  subject?: Subject | null;
  mode?: ExamMode | null;
}

const PENDING_RESULTS_KEY = 'exam_pending_results_v1';
const MAX_PENDING_RESULTS = 20;

function readPending(): Record<string, unknown>[] {
  try {
    const raw = localStorage.getItem(PENDING_RESULTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePending(rows: Record<string, unknown>[]): void {
  try {
    localStorage.setItem(PENDING_RESULTS_KEY, JSON.stringify(rows.slice(-MAX_PENDING_RESULTS)));
  } catch {
    /* ignore */
  }
}

async function insertResultRow(row: Record<string, unknown>): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('exam_results').insert(row);
    if (error) {
      console.warn('Supabase result insert error', error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.warn('Supabase result insert failed', e);
    return false;
  }
}

/** Retries results that failed to upload earlier (e.g. the student was offline). */
export async function flushPendingExamResults(): Promise<void> {
  const pending = readPending();
  if (!pending.length || !supabase) return;
  const stillPending: Record<string, unknown>[] = [];
  for (const row of pending) {
    if (!(await insertResultRow(row))) stillPending.push(row);
  }
  writePending(stillPending);
}

export async function saveExamResult(result: ExamResult, meta: ResultMeta = {}): Promise<void> {
  if (!supabase) return;
  // A test account's paper is graded on screen and then dropped, never stored.
  if (isTestName(meta.studentName)) return;
  const row: Record<string, unknown> = {
    student_id: meta.studentId ?? null,
    grade: meta.grade ?? null,
    subject: meta.subject ?? null,
    mode: meta.mode ?? null,
    total_score: result.totalScore,
    max_score: result.maxScore,
    mcq_score: result.mcqScore,
    tf_score: result.tfScore,
    essay_score: result.essayScore,
    is_passed: result.isPassed,
    details: {
      ...(result.details as unknown as Record<string, unknown>),
      ...(typeof result.durationSeconds === 'number'
        ? { durationSeconds: result.durationSeconds }
        : {}),
    },
  };

  if (!(await insertResultRow(row))) {
    // Keep it on the device and retry on the next save instead of losing it silently.
    writePending([...readPending(), row]);
  } else {
    void flushPendingExamResults();
  }
}
