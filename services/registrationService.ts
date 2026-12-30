import { Grade3Branch } from '../types';
import { supabase } from './supabaseService';
import { isTestName } from './testIdentity';

export type StudentBranchChoice = Grade3Branch | 'OTHER';

export interface StudentIdentity {
  name: string;
  committee: string;
  branch?: StudentBranchChoice | null;
  id?: string | null;
}

const IDENTITY_KEY = 'exam_student_identity';

/** Reads the identity saved on this device (null if the student never registered here). */
export function loadIdentity(): StudentIdentity | null {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.name === 'string' &&
      typeof parsed.committee === 'string' &&
      parsed.name.trim() &&
      parsed.committee.trim()
    ) {
      const validBranch: StudentBranchChoice | null =
        parsed.branch === 'BANKS' || parsed.branch === 'PROJECTS' || parsed.branch === 'OTHER'
          ? parsed.branch
          : null;
      return {
        name: parsed.name.trim(),
        committee: parsed.committee.trim(),
        branch: validBranch,
        id: typeof parsed.id === 'string' ? parsed.id : null,
      };
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Saves the identity on this device. There is no edit path in the UI. */
export function saveIdentity(identity: StudentIdentity): void {
  try {
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  } catch {
    /* ignore */
  }
}

/**
 * Records one visit. Called on every page load, so opening the site again bumps
 * the same student's counter (a cleared cache with the same name + committee
 * lands on the same row). Returns the student id, or null when it failed.
 */
export async function recordSignin(identity: StudentIdentity): Promise<string | null> {
  if (!supabase) return null;
  // Our own test sessions still work on the device, but they never enter the log.
  if (isTestName(identity.name)) return null;
  try {
    const { data, error } = await supabase.rpc('register_signin', {
      p_name: identity.name,
      p_committee: identity.committee,
    });
    if (error) {
      console.warn('signin record failed', error.message);
      return null;
    }
    return typeof data === 'string' ? data : null;
  } catch (e) {
    console.warn('signin record failed', e);
    return null;
  }
}

export interface RegistrationStudent {
  name: string;
  committee: string;
  visits: number;
  first_seen: string;
  last_seen: string;
  exams: number;
  avg_pct: number | null;
  best_pct: number | null;
  last_pct: number | null;
  passed: number;
  last_exam_at: string | null;
}

export interface RegistrationsPayload {
  total_students: number;
  total_signins: number;
  unlinked_results: number;
  students: RegistrationStudent[];
}

/** Private dashboard: answers only with the key that lives in the private link. */
export async function fetchRegistrations(
  key: string
): Promise<{ data?: RegistrationsPayload; error?: string }> {
  if (!supabase) return { error: 'قاعدة البيانات مش متظبطة' };
  const { data, error } = await supabase.rpc('admin_registrations', { p_key: key });
  if (error) {
    const msg = error.message || '';
    if (msg.includes('unauthorized')) return { error: 'الرابط مش صح' };
    return { error: msg };
  }
  return { data: data as RegistrationsPayload };
}

export interface DeleteStudentResult {
  ok?: boolean;
  error?: string;
  removed?: {
    students: number;
    results: number;
    activity: number;
    profiles: number;
    visitors: number;
    challenges: number;
  };
}

/**
 * Private dashboard: removes one student and everything attached to them —
 * the students row, exam results, activity trail, synced profile blob,
 * visitor-telemetry entries and challenge-leaderboard row. Runs server-side
 * with the private link key, so the deletion really sticks.
 */
export async function deleteStudent(
  key: string,
  name: string,
  committee: string,
  profileKey?: string
): Promise<DeleteStudentResult> {
  if (!supabase) return { error: 'قاعدة البيانات مش متظبطة' };
  const { data, error } = await supabase.rpc('admin_delete_student_full', {
    p_key: key,
    p_name: name,
    p_committee: committee,
    p_profile_key: profileKey ?? null,
  });
  if (error) {
    const msg = error.message || '';
    if (msg.includes('unauthorized')) return { error: 'الرابط مش صح' };
    if (msg.includes('does not exist') || msg.includes('schema cache')) {
      // Older database without the full-delete function: keep the old behaviour.
      const legacy = await supabase.rpc('admin_delete_student', {
        p_key: key,
        p_name: name,
        p_committee: committee,
      });
      if (legacy.error) return { error: legacy.error.message || 'فشل الحذف' };
      return { ok: true };
    }
    return { error: msg };
  }
  const payload = data as
    | {
        ok?: boolean;
        reason?: string;
        students?: number;
        results?: number;
        activity?: number;
        profiles?: number;
        visitors?: number;
        challenges?: number;
      }
    | null;
  if (payload && payload.ok === false) {
    return { error: payload.reason === 'missing_fields' ? 'بيانات الطالب ناقصة' : 'الطالب مش موجود' };
  }
  return {
    ok: true,
    removed: {
      students: payload?.students ?? 0,
      results: payload?.results ?? 0,
      activity: payload?.activity ?? 0,
      profiles: payload?.profiles ?? 0,
      visitors: payload?.visitors ?? 0,
      challenges: payload?.challenges ?? 0,
    },
  };
}
