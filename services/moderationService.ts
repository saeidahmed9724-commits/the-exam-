import { StudentModerationRecord, StudentWarningItem } from '../types';
import { sanitizePlainText } from '../utils/sanitize';
import { recordAdminAuditLog } from './auditService';
import { buildProfileKey } from './profileService';
import { loadAppState, saveAppState, supabase, supabaseEnabled } from './supabaseService';

export const MODERATION_PREFIX = 'student_moderation::';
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

async function persistModerationRecord(rec: StudentModerationRecord): Promise<StudentModerationRecord> {
  saveLocalModerationRecord(rec);
  if (supabaseEnabled) {
    await saveAppState(`${MODERATION_PREFIX}${rec.profileKey}`, rec);
  }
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

  await persistModerationRecord(next);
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

  await persistModerationRecord(next);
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

  const next: StudentModerationRecord = {
    ...existing,
    isBanned: false,
    banReason: undefined,
    bannedAt: undefined,
    updatedAt: new Date().toISOString(),
  };

  await persistModerationRecord(next);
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
