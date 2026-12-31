import { StudentModerationRecord, StudentWarningItem } from '../types';
import { sanitizePlainText } from '../utils/sanitize';
import { recordAdminAuditLog } from './auditService';
import { buildProfileKey } from './profileService';
import { loadAppState, saveAppState, supabase, supabaseEnabled } from './supabaseService';

export const MODERATION_PREFIX = 'student_moderation::';

/** How long a student has to correct a wrong name / committee before the account locks. */
export const IDENTITY_FIX_HOURS = 48;

/** The identity-correction warning that is still open on this record, if any. */
export function getActiveIdentityFix(
  rec: StudentModerationRecord | null | undefined
): StudentWarningItem | null {
  if (!rec || !Array.isArray(rec.warnings)) return null;
  return rec.warnings.find((w) => w.kind === 'identity_fix' && !w.resolvedAt) ?? null;
}

/** True once the 2-day window on an open identity-correction warning has run out. */
export function isIdentityFixExpired(rec: StudentModerationRecord | null | undefined): boolean {
  const fix = getActiveIdentityFix(rec);
  if (!fix || !fix.deadlineAt) return false;
  const deadline = new Date(fix.deadlineAt).getTime();
  return Number.isFinite(deadline) && Date.now() >= deadline;
}

/** An admin ban, or the automatic lock that follows an expired identity-correction deadline. */
export function isStudentBlocked(rec: StudentModerationRecord | null | undefined): boolean {
  return Boolean(rec?.isBanned) || isIdentityFixExpired(rec);
}

/** Which kind of lock is on the student right now, if any. */
export type StudentBlockKind = 'none' | 'banned' | 'identity_fix_expired';

export function getStudentBlockKind(
  rec: StudentModerationRecord | null | undefined
): StudentBlockKind {
  if (rec?.isBanned) return 'banned';
  if (isIdentityFixExpired(rec)) return 'identity_fix_expired';
  return 'none';
}

/** Short Arabic label for a lock, so every admin screen names it the same way. */
export function describeBlockAr(kind: StudentBlockKind): string {
  if (kind === 'banned') return 'محظور';
  if (kind === 'identity_fix_expired') return 'موقوف — مهلة البيانات خلصت';
  return '';
}

/** The admin write reached the server but the server refused it. */
export class ModerationSaveError extends Error {
  constructor() {
    super('الحفظ على السيرفر فشل — سجّل دخول الإدارة وجرّب تاني');
    this.name = 'ModerationSaveError';
  }
}

/** Short Arabic label for the time left on an identity-correction warning. */
export function formatIdentityFixRemaining(fix: StudentWarningItem | null | undefined): string {
  if (!fix || !fix.deadlineAt) return '';
  const ms = new Date(fix.deadlineAt).getTime() - Date.now();
  if (!Number.isFinite(ms)) return '';
  if (ms <= 0) return 'انتهت المهلة';
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 24) return `${Math.floor(hours / 24)} يوم و ${hours % 24} ساعة`;
  if (hours > 0) return `${hours} ساعة و ${minutes} دقيقة`;
  return `${minutes} دقيقة`;
}
const LOCAL_MOD_MAP_KEY = 'exam_student_moderation_map_v1';

function loadLocalModerationMap(): Record<string, StudentModerationRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_MOD_MAP_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalModerationRecord(rec: StudentModerationRecord): void {
  try {
    const map = loadLocalModerationMap();
    map[rec.profileKey] = rec;
    localStorage.setItem(LOCAL_MOD_MAP_KEY, JSON.stringify(map));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('exam-moderation-updated'));
    }
  } catch {
    /* ignore storage errors */
  }
}

function makeEmptyRecord(profileKey: string, name: string, committee: string): StudentModerationRecord {
  return {
    profileKey,
    name: name.trim(),
    committee: committee.trim(),
    isBanned: false,
    warnings: [],
    updatedAt: new Date().toISOString(),
  };
}

export async function fetchStudentModeration(
  profileKey: string
): Promise<StudentModerationRecord | null> {
  const localMap = loadLocalModerationMap();
  const localRec = localMap[profileKey] || null;

  if (!supabaseEnabled) return localRec;

  const remote = await loadAppState<StudentModerationRecord>(`${MODERATION_PREFIX}${profileKey}`);
  if (remote && remote.profileKey) {
    saveLocalModerationRecord(remote);
    return remote;
  }
  return localRec;
}

export async function fetchAllModerationRecords(): Promise<Record<string, StudentModerationRecord>> {
  const merged: Record<string, StudentModerationRecord> = { ...loadLocalModerationMap() };

  if (supabaseEnabled && supabase) {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('key, value')
        .like('key', `${MODERATION_PREFIX}%`);
      if (!error && Array.isArray(data)) {
        data.forEach((row: any) => {
          const val = row?.value as StudentModerationRecord | null;
          if (val && val.profileKey) {
            const existing = merged[val.profileKey];
            if (!existing || new Date(val.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()) {
              merged[val.profileKey] = val;
            }
          }
        });
      }
    } catch (e) {
      console.warn('Load moderation records failed', e);
    }
  }

  return merged;
}

/**
 * Writes the record on the device and on the server.
 * Admin actions pass `requireServer`, so a refused server write raises instead of
 * letting the screen claim success while the database still holds the old state.
 */
async function persistModerationRecord(
  rec: StudentModerationRecord,
  opts: { requireServer?: boolean } = {}
): Promise<StudentModerationRecord> {
  saveLocalModerationRecord(rec);
  if (!supabaseEnabled) return rec;
  const saved = await saveAppState(`${MODERATION_PREFIX}${rec.profileKey}`, rec);
  if (!saved && opts.requireServer) throw new ModerationSaveError();
  return rec;
}

export async function sendStudentBanWarning(params: {
  name: string;
  committee: string;
  reason: string;
}): Promise<StudentModerationRecord> {
  const profileKey = buildProfileKey(params.name, params.committee);
  const existing =
    (await fetchStudentModeration(profileKey)) ||
    makeEmptyRecord(profileKey, params.name, params.committee);

  const safeReason = sanitizePlainText(params.reason, 400);
  const warning: StudentWarningItem = {
    id: `warn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    reason: safeReason,
    createdAt: new Date().toISOString(),
  };

  const next: StudentModerationRecord = {
    ...existing,
    name: params.name.trim(),
    committee: params.committee.trim(),
    warnings: [warning, ...(existing.warnings || [])].slice(0, 20),
    updatedAt: new Date().toISOString(),
  };

  await persistModerationRecord(next, { requireServer: true });
  void recordAdminAuditLog(
    'STUDENT_WARNED',
    `${params.name} (#${params.committee})`,
    `تحذير بالحظر — السبب: ${safeReason}`
  );
  return next;
}

export async function banStudent(params: {
  name: string;
  committee: string;
  reason: string;
}): Promise<StudentModerationRecord> {
  const profileKey = buildProfileKey(params.name, params.committee);
  const existing =
    (await fetchStudentModeration(profileKey)) ||
    makeEmptyRecord(profileKey, params.name, params.committee);

  const safeReason = sanitizePlainText(params.reason, 400);
  const now = new Date().toISOString();

  const next: StudentModerationRecord = {
    ...existing,
    name: params.name.trim(),
    committee: params.committee.trim(),
    isBanned: true,
    banReason: safeReason,
    bannedAt: now,
    updatedAt: now,
  };

  await persistModerationRecord(next, { requireServer: true });
  void recordAdminAuditLog(
    'STUDENT_BANNED',
    `${params.name} (#${params.committee})`,
    `حظر من الموقع — السبب: ${safeReason}`
  );
  return next;
}

export async function unbanStudent(params: {
  name: string;
  committee: string;
}): Promise<StudentModerationRecord> {
  const profileKey = buildProfileKey(params.name, params.committee);
  const existing =
    (await fetchStudentModeration(profileKey)) ||
    makeEmptyRecord(profileKey, params.name, params.committee);

  const now = new Date().toISOString();
  const next: StudentModerationRecord = {
    ...existing,
    isBanned: false,
    banReason: undefined,
    bannedAt: undefined,
    // Lifting the block also closes any open identity-correction deadline, otherwise
    // the automatic lock would put the account straight back into the blocked state.
    warnings: (existing.warnings || []).map((w) =>
      w.kind === 'identity_fix' && !w.resolvedAt ? { ...w, resolvedAt: now } : w
    ),
    updatedAt: now,
  };

  await persistModerationRecord(next, { requireServer: true });
  void recordAdminAuditLog(
    'STUDENT_UNBANNED',
    `${params.name} (#${params.committee})`,
    'إلغاء حظر الطالب وإعادة السماح له بدخول الموقع'
  );
  return next;
}

export async function acknowledgeStudentWarning(
  profileKey: string,
  warningId: string
): Promise<StudentModerationRecord | null> {
  const existing = await fetchStudentModeration(profileKey);
  if (!existing) return null;

  const now = new Date().toISOString();
  const next: StudentModerationRecord = {
    ...existing,
    warnings: (existing.warnings || []).map((w) =>
      w.id === warningId && !w.acknowledgedAt ? { ...w, acknowledgedAt: now } : w
    ),
    updatedAt: now,
  };

  return persistModerationRecord(next);
}

/**
 * Warn a student that the name / committee on the site is wrong and that the account
 * will be locked automatically if it is not corrected within `hours` (default 48).
 * Re-sending replaces the previous identity-fix warning and restarts the window.
 */
export async function sendIdentityFixWarning(params: {
  name: string;
  committee: string;
  reason: string;
  hours?: number;
}): Promise<StudentModerationRecord> {
  const profileKey = buildProfileKey(params.name, params.committee);
  const existing =
    (await fetchStudentModeration(profileKey)) ||
    makeEmptyRecord(profileKey, params.name, params.committee);

  const hours =
    Number.isFinite(params.hours) && (params.hours as number) > 0
      ? (params.hours as number)
      : IDENTITY_FIX_HOURS;
  const now = new Date();
  const deadlineAt = new Date(now.getTime() + hours * 60 * 60 * 1000).toISOString();
  const safeReason = sanitizePlainText(params.reason, 400);

  const fix: StudentWarningItem = {
    id: `fix_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    reason: safeReason,
    createdAt: now.toISOString(),
    kind: 'identity_fix',
    deadlineAt,
  };

  const next: StudentModerationRecord = {
    ...existing,
    name: params.name.trim(),
    committee: params.committee.trim(),
    warnings: [fix, ...(existing.warnings || []).filter((w) => w.kind !== 'identity_fix')].slice(0, 20),
    updatedAt: now.toISOString(),
  };

  await persistModerationRecord(next, { requireServer: true });
  void recordAdminAuditLog(
    'STUDENT_IDENTITY_WARNED',
    `${params.name} (#${params.committee})`,
    `تحذير تصحيح بيانات — المهلة ${hours} ساعة`
  );
  return next;
}

/** Close the identity-correction warning without banning (admin lifted the lock). */
export async function resolveIdentityFix(
  profileKey: string
): Promise<StudentModerationRecord | null> {
  const existing = await fetchStudentModeration(profileKey);
  if (!existing) return null;

  const now = new Date().toISOString();
  const next: StudentModerationRecord = {
    ...existing,
    warnings: (existing.warnings || []).map((w) =>
      w.kind === 'identity_fix' && !w.resolvedAt ? { ...w, resolvedAt: now } : w
    ),
    updatedAt: now,
  };

  await persistModerationRecord(next, { requireServer: true });
  void recordAdminAuditLog(
    'STUDENT_IDENTITY_FIX_RESOLVED',
    `${existing.name} (#${existing.committee})`,
    'رفع إيقاف تصحيح البيانات'
  );
  return next;
}
