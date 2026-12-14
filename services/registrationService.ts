import { supabase } from './supabaseService';

export interface StudentIdentity {
  name: string;
  committee: string;
  id?: string | null;
}

const IDENTITY_KEY = 'exam_student_identity';
const SESSION_KEY = 'exam_signin_recorded';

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
      return {
        name: parsed.name.trim(),
        committee: parsed.committee.trim(),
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
 * Records one sign-in for this browser session. One row per student in the
 * database: a repeat sign-in bumps that student's visit count instead of
 * creating a second row. Returns the student id, or null when it failed.
 * Students can only insert; they can never read rows back.
 */
export async function recordSignin(identity: StudentIdentity): Promise<string | null> {
  if (!supabase) return null;
  try {
    if (sessionStorage.getItem(SESSION_KEY)) return identity.id ?? null;
    sessionStorage.setItem(SESSION_KEY, '1');
    const { data, error } = await supabase.rpc('register_signin', {
      p_name: identity.name,
      p_committee: identity.committee,
    });
    if (error) {
      sessionStorage.removeItem(SESSION_KEY);
      console.warn('signin record failed', error.message);
      return null;
    }
    return typeof data === 'string' ? data : null;
  } catch (e) {
    sessionStorage.removeItem(SESSION_KEY);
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
