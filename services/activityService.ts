import { supabase } from './supabaseService';
import { loadIdentity, StudentIdentity } from './registrationService';
import { isTestName } from './testIdentity';

/**
 * Per-student activity trail.
 *
 * Every meaningful step a student takes inside the site is appended to the
 * public.student_activity table (server timestamp) through the
 * log_student_activity RPC. The private registrations dashboard reads it back
 * with the key in the private link.
 *
 * Logging is best effort: a failed insert is queued on the device and retried
 * on the next step, so an offline moment never breaks the exam flow.
 */

export type ActivityKind =
  | 'entry'
  | 'nav'
  | 'subject'
  | 'exam_start'
  | 'exam_finish'
  | 'quiz'
  | 'challenge'
  | 'profile'
  | 'resource';

export interface ActivityInput {
  kind: ActivityKind;
  label?: string;
  subject?: string | null;
  detail?: Record<string, unknown>;
}

export interface StudentActivityEvent {
  id: number;
  kind: string;
  subject: string | null;
  label: string;
  detail: Record<string, unknown> | null;
  session: string | null;
  created_at: string;
}

const SESSION_KEY = 'exam_activity_session_v1';
const PENDING_KEY = 'exam_activity_pending_v1';
const MAX_PENDING = 60;
const MAX_SUBJECT = 60;
const MAX_LABEL = 200;

/** One id per browser session, so a visit's steps can be read together. */
export function getActivitySessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(SESSION_KEY, generated);
    return generated;
  } catch {
    return `s_${Date.now().toString(36)}`;
  }
}

function readPending(): ActivityInput[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePending(rows: ActivityInput[]): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(rows.slice(-MAX_PENDING)));
  } catch {
    /* ignore */
  }
}

function pushPending(event: ActivityInput): void {
  writePending([...readPending(), event]);
}

async function sendEvent(studentId: string, event: ActivityInput): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.rpc('log_student_activity', {
      p_student_id: studentId,
      p_kind: event.kind,
      p_subject: event.subject ? String(event.subject).slice(0, MAX_SUBJECT) : null,
      p_label: (event.label || '').slice(0, MAX_LABEL),
      p_detail: event.detail ?? {},
      p_session: getActivitySessionId(),
    });
    if (error) {
      console.warn('activity log failed', error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.warn('activity log error', e);
    return false;
  }
}

let flushing = false;

async function flushPending(studentId: string): Promise<void> {
  const pending = readPending();
  if (!pending.length) return;
  const stillPending: ActivityInput[] = [];
  for (const event of pending.slice(0, 20)) {
    if (!(await sendEvent(studentId, event))) stillPending.push(event);
  }
  writePending([...stillPending, ...pending.slice(20)]);
}

/**
 * Records one step. Safe to call from any handler: never throws, never blocks
 * the UI, and queues the event if the student id is not known yet.
 */
export function logActivity(event: ActivityInput, identity?: StudentIdentity | null): void {
  const who = identity ?? loadIdentity();
  // Test accounts are not traced at all (no rows, no queued retries).
  if (isTestName(who?.name)) return;
  const studentId = who?.id ?? loadIdentity()?.id ?? null;
  if (!studentId) {
    pushPending(event);
    return;
  }
  void sendEvent(studentId, event);
  if (!flushing) {
    flushing = true;
    void flushPending(studentId).finally(() => {
      flushing = false;
    });
  }
}

/**
 * Sends anything queued before the student id was known (the first visit logs
 * "فتح الموقع" before register_signin returns). Call it once the id arrives.
 */
export function resumeActivity(identity?: StudentIdentity | null): void {
  const who = identity ?? loadIdentity();
  if (isTestName(who?.name)) return;
  const studentId = who?.id ?? loadIdentity()?.id ?? null;
  if (!studentId || flushing) return;
  flushing = true;
  void flushPending(studentId).finally(() => {
    flushing = false;
  });
}

/** Private dashboard: one student's trail, newest first. */
export async function fetchStudentActivity(
  accessKey: string,
  name: string,
  committee: string,
  limit = 300
): Promise<{ events?: StudentActivityEvent[]; error?: string }> {
  if (!supabase) return { error: 'قاعدة البيانات مش متظبطة' };
  const { data, error } = await supabase.rpc('admin_student_activity', {
    p_key: accessKey,
    p_name: name,
    p_committee: committee,
    p_limit: limit,
  });
  if (error) {
    const msg = error.message || '';
    if (msg.includes('unauthorized')) return { error: 'الرابط مش صح' };
    if (msg.includes('does not exist') || msg.includes('schema cache')) {
      return { error: 'سجل الخطوات لسه مش متفعّل على قاعدة البيانات' };
    }
    return { error: msg };
  }
  return { events: (data as StudentActivityEvent[]) || [] };
}
