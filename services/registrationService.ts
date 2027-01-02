import { Grade, Grade3Branch } from '../types';
import { supabase } from './supabaseService';
import { isTestName } from './testIdentity';
import { buildProfileKey } from './profileService';
import { validateCommittee, validateName } from './studentValidation';

export type StudentBranchChoice = Grade3Branch | 'OTHER';

export interface StudentIdentity {
  name: string;
  committee: string;
  /**
   * The stable profile key minted at first registration. Editing the name or
   * the committee updates the data but keeps this, so the same person keeps one
   * profile, one Friend ID, one set of friends and one row in the admin list.
   */
  profileKey?: string | null;
  branch?: StudentBranchChoice | null;
  /** The grade the student picked once; the site stops asking after this. */
  grade?: Grade | null;
  id?: string | null;
}

const IDENTITY_KEY = 'exam_student_identity';

/**
 * Reads the identity saved on this device (null if the student never registered here).
 * A stored identity only counts when it is one the site accepts today: a real name and a
 * committee from 1 to 26. Anything else opens the sign-in gate again, so a device that kept
 * a name-less or out-of-range identity cannot keep using it.
 */
export function loadIdentity(): StudentIdentity | null {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.name === 'string' &&
      typeof parsed.committee === 'string' &&
      !validateName(parsed.name) &&
      !validateCommittee(parsed.committee)
    ) {
      const validBranch: StudentBranchChoice | null =
        parsed.branch === 'BANKS' || parsed.branch === 'PROJECTS' || parsed.branch === 'OTHER'
          ? parsed.branch
          : null;
      const validGrade: Grade | null =
        parsed.grade === '1' || parsed.grade === '2' || parsed.grade === '3' ? parsed.grade : null;
      return {
        name: parsed.name.trim(),
        committee: parsed.committee.trim(),
        // Kept across reloads: without it every page load would fall back to a
        // name-derived key and an edit would look like a new person again.
        profileKey:
          typeof parsed.profileKey === 'string' && parsed.profileKey.trim()
            ? parsed.profileKey.trim()
            : null,
        branch: validBranch,
        grade: validGrade,
        id: typeof parsed.id === 'string' ? parsed.id : null,
      };
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Challenge guest: someone who opened an invite link and only typed a name.
 * They can play right away; a committee number is only needed for the friends
 * list. The guest seat lives under its own key so it never counts as a full
 * registration and the grade/branch gate stays exactly as it was.
 */
const GUEST_KEY = 'exam_challenge_guest_v1';

function guestToken(): string {
  let digits = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(6);
    crypto.getRandomValues(arr);
    digits = Array.from(arr, (n) => String(n % 10)).join('');
  } else {
    digits = String(Math.floor(100000 + Math.random() * 900000));
  }
  // 9xxxxx is outside the real committee range (1..26), so a guest key can never
  // collide with a registered student.
  return `9${digits.slice(0, 5)}`;
}

export function makeGuestIdentity(rawName: string, committee?: string): StudentIdentity {
  const name = rawName.trim().replace(/\s+/g, ' ');
  const cleanCommittee = (committee || '').trim();
  return {
    name,
    committee: cleanCommittee ? cleanCommittee : guestToken(),
    branch: null,
    grade: null,
    id: null,
  };
}

export function isGuestIdentity(identity: StudentIdentity | null | undefined): boolean {
  if (!identity) return false;
  const n = Number(identity.committee);
  return !Number.isFinite(n) || n < 1 || n > 26;
}

export function saveGuestIdentity(identity: StudentIdentity): void {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(identity));
  } catch {
    /* ignore */
  }
}

export function loadGuestIdentity(): StudentIdentity | null {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.name !== 'string' || typeof parsed.committee !== 'string') {
      return null;
    }
    const name = parsed.name.trim();
    if (!name) return null;
    return {
      name,
      committee: parsed.committee.trim(),
      branch: null,
      grade: null,
      id: null,
    };
  } catch {
    return null;
  }
}

export function clearGuestIdentity(): void {
  try {
    localStorage.removeItem(GUEST_KEY);
  } catch {
    /* ignore */
  }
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
      // The stable key minted at registration: an edit keeps the same row.
      p_profile_key: identity.profileKey || buildProfileKey(identity.name, identity.committee),
      // The student id this device already holds: the row follows it through an
      // edit even when the row predates profile keys.
      p_student_id: identity.id || null,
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
  id?: string;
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

export interface StudentFriendRow {
  profileKey: string;
  name: string;
  friendId: string;
  committee?: string;
  sinceMs?: number;
  favorite?: boolean;
  id?: string;
  createdMs?: number;
}

export interface StudentFriendsPayload {
  ok: boolean;
  user: { profileKey: string; friendId: string; name: string; presence: string; presenceVisible: boolean } | null;
  friends: StudentFriendRow[];
  incoming: StudentFriendRow[];
  outgoing: StudentFriendRow[];
  blocked: StudentFriendRow[];
  blockedBy: StudentFriendRow[];
}

/** One student's friendships for the private registrations page. */
export async function fetchStudentFriends(
  key: string,
  profileKey: string
): Promise<{ data?: StudentFriendsPayload; error?: string }> {
  if (!supabase) return { error: 'قاعدة البيانات مش متظبطة' };
  const { data, error } = await supabase.rpc('admin_student_friends', {
    p_key: key,
    p_profile_key: profileKey,
  });
  if (error) {
    const msg = error.message || '';
    if (msg.includes('unauthorized')) return { error: 'الرابط مش صح' };
    return { error: msg };
  }
  return { data: data as StudentFriendsPayload };
}

export interface IdentityChangeRecord {
  id: string;
  old_name: string;
  old_committee: string;
  new_name: string;
  new_committee: string;
  created_at: string;
}

async function identityHistoryRequest(
  body: Record<string, unknown>
): Promise<Record<string, any>> {
  const response = await fetch('/api/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.ok) {
    return { error: payload?.error || 'تعذر الاتصال بسجل تعديلات البيانات' };
  }
  return payload;
}

/** Records an edit only after both the old and new registration rows exist. */
export async function recordStudentIdentityChange(
  oldIdentity: Pick<StudentIdentity, 'name' | 'committee'>,
  newIdentity: Pick<StudentIdentity, 'name' | 'committee'>
): Promise<boolean> {
  if (isTestName(oldIdentity.name) || isTestName(newIdentity.name)) return false;
  try {
    const result = await identityHistoryRequest({
      action: 'record_identity_change',
      oldName: oldIdentity.name,
      oldCommittee: oldIdentity.committee,
      newName: newIdentity.name,
      newCommittee: newIdentity.committee,
    });
    if (result.error) {
      console.warn('identity change record failed', result.error);
      return false;
    }
    return result.recorded === true;
  } catch (e) {
    console.warn('identity change record failed', e);
    return false;
  }
}

/** Private dashboard: recent identity changes, newest first. */
export async function fetchIdentityChanges(
  key: string,
  limit = 200
): Promise<{ changes?: IdentityChangeRecord[]; error?: string }> {
  try {
    const result = await identityHistoryRequest({ action: 'list_identity_changes', accessKey: key });
    if (result.error) return { error: result.error };
    return { changes: Array.isArray(result.changes) ? result.changes.slice(0, limit) : [] };
  } catch (e) {
    console.warn('identity changes load failed', e);
    return { error: 'تعذر تحميل سجل تعديلات البيانات' };
  }
}

/** Private dashboard: linked identity changes for one current student identity. */
export async function fetchStudentIdentityHistory(
  key: string,
  name: string,
  committee: string
): Promise<{ changes?: IdentityChangeRecord[]; error?: string }> {
  try {
    const result = await identityHistoryRequest({ action: 'student_identity_history', accessKey: key, name, committee });
    if (result.error) return { error: result.error };
    return { changes: Array.isArray(result.changes) ? result.changes : [] };
  } catch (e) {
    console.warn('student identity history load failed', e);
    return { error: 'تعذر تحميل سجل تعديلات البيانات' };
  }
}

async function deleteStudentIdentityHistory(
  key: string,
  name: string,
  committee: string
): Promise<number | null> {
  try {
    const result = await identityHistoryRequest({ action: 'delete_identity_history', accessKey: key, name, committee });
    return result.error ? null : Number(result.deleted || 0);
  } catch {
    return null;
  }
}

export interface DeleteStudentResult {
  ok?: boolean;
  error?: string;
  removed?: {
    students?: number;
    results?: number;
    activity?: number;
    profiles?: number;
    visitors?: number;
    challenges?: number;
    identity_changes?: number;
  };
  historyCleanupFailed?: boolean;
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
      const historyRemoved = await deleteStudentIdentityHistory(key, name, committee);
      return {
        ok: true,
        historyCleanupFailed: historyRemoved === null,
        removed: { identity_changes: historyRemoved ?? 0 },
      };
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
  const historyRemoved = await deleteStudentIdentityHistory(key, name, committee);
  return {
    ok: true,
    historyCleanupFailed: historyRemoved === null,
    removed: {
      students: payload?.students ?? 0,
      results: payload?.results ?? 0,
      activity: payload?.activity ?? 0,
      profiles: payload?.profiles ?? 0,
      visitors: payload?.visitors ?? 0,
      challenges: payload?.challenges ?? 0,
      identity_changes: historyRemoved ?? 0,
    },
  };
}
