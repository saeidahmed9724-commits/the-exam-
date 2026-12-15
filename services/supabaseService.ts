import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ExamResult, ExamMode, Grade, Subject } from '../types';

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
    if (error || !data) return null;
    return (data.value as T) ?? null;
  } catch (e) {
    console.warn('Supabase load failed', key, e);
    return null;
  }
}

export async function saveAppState(key: string, value: unknown): Promise<void> {
  if (!supabase) return;
  try {
    await supabase
      .from('app_state')
      .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  } catch (e) {
    console.warn('Supabase save failed', key, e);
  }
}

export interface ResultMeta {
  studentId?: string | null;
  grade?: Grade | null;
  subject?: Subject | null;
  mode?: ExamMode | null;
}

export async function saveExamResult(result: ExamResult, meta: ResultMeta = {}): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('exam_results').insert({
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
    });
  } catch (e) {
    console.warn('Supabase result save failed', e);
  }
}
