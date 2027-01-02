import { AdaptiveMistakeState, ExamAttemptRecord, StudentProfileData } from '../types';
import { mergeAdaptiveStates } from './adaptiveMistakesService';
import { loadAppState, saveAppState, supabase, supabaseEnabled } from './supabaseService';
import { StudentIdentity } from './registrationService';
import { collectFullTelemetry } from './visitorLogService';
import { detectDevice, detectDeviceLabelSync } from './deviceInfo';
import { isTestName } from './testIdentity';

const LOCAL_PROFILE_KEY = 'exam_student_profile_v1';
const PROFILE_PREFIX = 'student_profile::';
const ANDROID_BROWSER_SEEN_KEY = 'exam_android_browser_seen_v1';

export function isAndroidNativeApp(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    typeof (window as unknown as { AndroidBridge?: unknown }).AndroidBridge !== 'undefined' ||
    /; wv\)/i.test(ua)
  );
}

export function isAndroidMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (isAndroidNativeApp()) return false;
  const ua = navigator.userAgent || '';
  return /android/i.test(ua);
}

export function markAndroidBrowserSeen(): void {
  try {
    localStorage.setItem(ANDROID_BROWSER_SEEN_KEY, '1');
  } catch {
    /* ignore */
  }
}

export function hasPriorAndroidBrowserHistory(): boolean {
  if (isAndroidNativeApp()) return false;
  if (isAndroidMobileBrowser()) {
    markAndroidBrowserSeen();
    return true;
  }
  try {
    if (localStorage.getItem(ANDROID_BROWSER_SEEN_KEY) === '1') return true;
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudentProfileData>;
      if (parsed?.usedAndroidBrowser || parsed?.deviceLabel === '📱 موبايل أندرويد') {
        markAndroidBrowserSeen();
        return true;
      }
    }
  } catch {
    /* ignore */
  }
  return false;
}

export function formatDurationAr(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  if (s < 60) return `${s} ث`;
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours} س ${mins} د` : `${hours} س`;
  }
  return secs > 0 ? `${mins} د ${secs} ث` : `${mins} د`;
}

/**
 * The key that identifies this person. A profile minted at registration carries
 * its key; an identity from before that (or from an old link) falls back to the
 * name+committee key, which is what the site used to do.
 */
export function profileKeyOf(identity: StudentIdentity | null | undefined): string {
  if (!identity) return '';
  const stored = (identity.profileKey || '').trim();
  if (stored) return stored;
  return buildProfileKey(identity.name, identity.committee);
}

export function buildProfileKey(name: string, committee: string): string {
  const cleanName = name.trim().replace(/\s+/g, ' ').toLowerCase();
  const cleanComm = committee.trim();
  // Safe deterministic hex encoding of UTF-8 name + committee
  let hex = '';
  for (let i = 0; i < cleanName.length; i++) {
    hex += cleanName.charCodeAt(i).toString(16);
  }
  return `${cleanComm}_${hex.slice(0, 64)}`;
}

async function detectDeviceLabel(): Promise<string> {
  try {
    const info = await detectDevice();
    return info.label || detectDeviceLabelSync();
  } catch {
    return detectDeviceLabelSync();
  }
}

function createEmptyProfile(identity: StudentIdentity): StudentProfileData {
  const now = new Date().toISOString();
  const fromAndroidBrowser = isAndroidMobileBrowser();
  if (fromAndroidBrowser) markAndroidBrowserSeen();
  return {
    key: profileKeyOf(identity),
    name: identity.name.trim(),
    committee: identity.committee.trim(),
    branch: identity.branch ?? null,
    studentId: identity.id ?? null,
    visits: 1,
    firstSeen: now,
    lastSeen: now,
    deviceLabel: detectDeviceLabelSync(),
    usedAndroidBrowser: fromAndroidBrowser,
    attempts: [],
  };
}

export function loadLocalStudentProfile(identity: StudentIdentity): StudentProfileData {
  const expectedKey = profileKeyOf(identity);
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StudentProfileData;
      if (parsed && parsed.key === expectedKey && Array.isArray(parsed.attempts)) {
        return {
          ...parsed,
          name: identity.name,
          committee: identity.committee,
          branch: identity.branch ?? parsed.branch ?? null,
          studentId: identity.id ?? parsed.studentId ?? null,
        };
      }
    }
  } catch {
    /* ignore */
  }
  return createEmptyProfile(identity);
}

export function saveLocalStudentProfile(profile: StudentProfileData): void {
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    /* ignore */
  }
}

function mergeAttempts(a: ExamAttemptRecord[], b: ExamAttemptRecord[]): ExamAttemptRecord[] {
  const map = new Map<string, ExamAttemptRecord>();
  [...a, ...b].forEach((item) => {
    if (item && item.id) map.set(item.id, item);
  });
  return Array.from(map.values())
    .sort((x, y) => new Date(y.createdAt).getTime() - new Date(x.createdAt).getTime())
    .slice(0, 80);
}

export async function syncStudentProfileOnEntry(
  identity: StudentIdentity,
  bumpVisit: boolean
): Promise<StudentProfileData> {
  // Test accounts keep a device-local profile only; nothing is synced to the server.
  if (isTestName(identity.name)) return loadLocalStudentProfile(identity);
  let profile = loadLocalStudentProfile(identity);
  const now = new Date().toISOString();

  let remoteSawAndroidBrowser = false;
  if (supabaseEnabled) {
    const remote = await loadAppState<StudentProfileData>(`${PROFILE_PREFIX}${profile.key}`);
    if (remote && Array.isArray(remote.attempts)) {
      remoteSawAndroidBrowser = Boolean(
        remote.usedAndroidBrowser || remote.deviceLabel === '📱 موبايل أندرويد'
      );
      profile = {
        ...profile,
        visits: Math.max(profile.visits, remote.visits || 0),
        firstSeen:
          remote.firstSeen && remote.firstSeen < profile.firstSeen
            ? remote.firstSeen
            : profile.firstSeen,
        usedAndroidBrowser: Boolean(profile.usedAndroidBrowser || remoteSawAndroidBrowser),
        telemetry: remote.telemetry || profile.telemetry,
        ipHistory: Array.isArray(remote.ipHistory) ? remote.ipHistory : profile.ipHistory,
        attempts: mergeAttempts(profile.attempts, remote.attempts),
        adaptiveMistakes: mergeAdaptiveStates(profile.adaptiveMistakes, remote.adaptiveMistakes),
      };
    }
  }

  const currentIsAndroidBrowser = isAndroidMobileBrowser();
  const stickyAndroidBrowser = Boolean(
    currentIsAndroidBrowser ||
      remoteSawAndroidBrowser ||
      profile.usedAndroidBrowser ||
      profile.deviceLabel === '📱 موبايل أندرويد'
  );
  if (stickyAndroidBrowser && !isAndroidNativeApp()) {
    markAndroidBrowserSeen();
  }

  const telemetry = await collectFullTelemetry();
  const prevIps = Array.isArray(profile.ipHistory) ? profile.ipHistory : [];
  const nextIpHistory = telemetry.ip
    ? [telemetry.ip, ...prevIps.filter((x) => x !== telemetry.ip)].slice(0, 6)
    : prevIps;

  const currentDevice = await detectDeviceLabel();
  const nextBranch = identity.branch ?? profile.branch ?? null;
  if (bumpVisit) {
    profile = {
      ...profile,
      branch: nextBranch,
      visits: Math.max(1, profile.visits + 1),
      lastSeen: now,
      deviceLabel: currentDevice,
      usedAndroidBrowser: stickyAndroidBrowser,
      telemetry,
      ipHistory: nextIpHistory,
    };
  } else {
    profile = {
      ...profile,
      branch: nextBranch,
      lastSeen: now,
      deviceLabel: currentDevice,
      usedAndroidBrowser: stickyAndroidBrowser,
      telemetry,
      ipHistory: nextIpHistory,
    };
  }

  saveLocalStudentProfile(profile);
  if (supabaseEnabled) {
    void saveAppState(`${PROFILE_PREFIX}${profile.key}`, profile);
  }
  return profile;
}

export async function recordExamAttemptToProfile(
  identity: StudentIdentity,
  attempt: ExamAttemptRecord,
  adaptiveMistakes?: AdaptiveMistakeState
): Promise<StudentProfileData> {
  if (isTestName(identity.name)) return loadLocalStudentProfile(identity);
  const current = loadLocalStudentProfile(identity);
  const next: StudentProfileData = {
    ...current,
    branch: identity.branch ?? current.branch ?? null,
    studentId: identity.id ?? current.studentId ?? null,
    lastSeen: new Date().toISOString(),
    attempts: mergeAttempts([attempt], current.attempts),
    ...(adaptiveMistakes ? { adaptiveMistakes } : {}),
  };

  saveLocalStudentProfile(next);
  if (supabaseEnabled) {
    void saveAppState(`${PROFILE_PREFIX}${next.key}`, next);
  }
  return next;
}

/**
 * Updates the student's profile when they edit their Name or Committee only,
 * preserving their past attempts & visits across the typo/committee correction.
 */
export async function updateProfileIdentity(
  oldIdentity: StudentIdentity,
  nextIdentity: StudentIdentity
): Promise<StudentProfileData> {
  const oldProfile = loadLocalStudentProfile(oldIdentity);
  // Editing keeps the profile this person already has. The key only changes
  // when they never had one (an old identity from before keys were stored).
  const newKey = profileKeyOf(oldIdentity) || profileKeyOf(nextIdentity);
  const now = new Date().toISOString();

  let targetRemote: StudentProfileData | null = null;
  if (supabaseEnabled) {
    targetRemote = await loadAppState<StudentProfileData>(`${PROFILE_PREFIX}${newKey}`);
  }

  const nextProfile: StudentProfileData = {
    key: newKey,
    name: nextIdentity.name.trim(),
    committee: normalizeCommitteeSafe(nextIdentity.committee),
    studentId: nextIdentity.id ?? targetRemote?.studentId ?? oldProfile.studentId ?? null,
    visits: Math.max(oldProfile.visits || 1, targetRemote?.visits || 1),
    firstSeen:
      targetRemote?.firstSeen && targetRemote.firstSeen < oldProfile.firstSeen
        ? targetRemote.firstSeen
        : oldProfile.firstSeen,
    lastSeen: now,
    deviceLabel: await detectDeviceLabel(),
    attempts: mergeAttempts(oldProfile.attempts || [], targetRemote?.attempts || []),
  };

  saveLocalStudentProfile(nextProfile);
  if (supabaseEnabled) {
    void saveAppState(`${PROFILE_PREFIX}${newKey}`, nextProfile);
  }
  return nextProfile;
}

function normalizeCommitteeSafe(committee: string): string {
  return committee.trim();
}

export interface SubjectStatBreakdown {
  subjectKey: string;
  subjectTitle: string;
  gradeTitle: string;
  examsCount: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  durationSeconds: number;
  accuracyPct: number;
  bestPct: number;
  lastExamAt: string;
}

export interface ComputedProfileStats {
  totalExams: number;
  passedExams: number;
  uniqueSubjectsCount: number;
  totalQuestions: number;
  totalCorrect: number;
  totalWrong: number;
  overallAccuracyPct: number;
  avgScorePct: number;
  totalDurationSeconds: number;
  avgDurationSeconds: number;
  subjects: SubjectStatBreakdown[];
}

export function computeProfileStats(profile: StudentProfileData): ComputedProfileStats {
  const attempts = profile.attempts || [];
  let passedExams = 0;
  let totalQuestions = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let sumPct = 0;
  let totalDurationSeconds = 0;

  const subjectMap = new Map<string, SubjectStatBreakdown>();

  attempts.forEach((a) => {
    if (a.isPassed) passedExams++;
    totalQuestions += a.totalQuestions || 0;
    totalCorrect += a.correctCount || 0;
    totalWrong += a.wrongCount || 0;
    sumPct += a.percentage || 0;
    totalDurationSeconds += a.durationSeconds || 0;

    const sKey = `${a.grade}::${a.subject || a.subjectTitle}`;
    const existing = subjectMap.get(sKey);
    if (!existing) {
      subjectMap.set(sKey, {
        subjectKey: sKey,
        subjectTitle: a.subjectTitle,
        gradeTitle: a.gradeTitle,
        examsCount: 1,
        totalQuestions: a.totalQuestions || 0,
        correctCount: a.correctCount || 0,
        wrongCount: a.wrongCount || 0,
        durationSeconds: a.durationSeconds || 0,
        accuracyPct:
          (a.totalQuestions || 0) > 0
            ? Math.round(((a.correctCount || 0) / a.totalQuestions) * 100)
            : 0,
        bestPct: Math.round(a.percentage || 0),
        lastExamAt: a.createdAt,
      });
    } else {
      existing.examsCount += 1;
      existing.totalQuestions += a.totalQuestions || 0;
      existing.correctCount += a.correctCount || 0;
      existing.wrongCount += a.wrongCount || 0;
      existing.durationSeconds += a.durationSeconds || 0;
      existing.accuracyPct =
        existing.totalQuestions > 0
          ? Math.round((existing.correctCount / existing.totalQuestions) * 100)
          : 0;
      existing.bestPct = Math.max(existing.bestPct, Math.round(a.percentage || 0));
      if (new Date(a.createdAt).getTime() > new Date(existing.lastExamAt).getTime()) {
        existing.lastExamAt = a.createdAt;
      }
    }
  });

  const subjects = Array.from(subjectMap.values()).sort(
    (x, y) => new Date(y.lastExamAt).getTime() - new Date(x.lastExamAt).getTime()
  );

  return {
    totalExams: attempts.length,
    passedExams,
    uniqueSubjectsCount: subjects.length,
    totalQuestions,
    totalCorrect,
    totalWrong,
    overallAccuracyPct:
      totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0,
    avgScorePct: attempts.length > 0 ? Math.round(sumPct / attempts.length) : 0,
    totalDurationSeconds,
    avgDurationSeconds:
      attempts.length > 0 ? Math.round(totalDurationSeconds / attempts.length) : 0,
    subjects,
  };
}

/**
 * ADMIN ONLY: fetches all synced student profiles from Supabase app_state.
 * Never exposed to normal students.
 */
export async function fetchAllStudentProfilesForAdmin(): Promise<StudentProfileData[]> {
  const byKey = new Map<string, StudentProfileData>();

  // Include current browser's cached profile if any
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      const local = JSON.parse(raw) as StudentProfileData;
      if (local && local.key) byKey.set(local.key, local);
    }
  } catch {
    /* ignore */
  }

  if (supabaseEnabled && supabase) {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('key, value')
        .like('key', `${PROFILE_PREFIX}%`);
      if (!error && Array.isArray(data)) {
        data.forEach((row: any) => {
          const val = row?.value as StudentProfileData | null;
          if (val && val.name && val.committee) {
            const key = val.key || String(row.key).replace(PROFILE_PREFIX, '');
            const existing = byKey.get(key);
            if (!existing) {
              byKey.set(key, { ...val, key, attempts: val.attempts || [] });
            } else {
              byKey.set(key, {
                ...val,
                key,
                visits: Math.max(existing.visits || 0, val.visits || 0),
                attempts: mergeAttempts(existing.attempts || [], val.attempts || []),
              });
            }
          }
        });
      }
    } catch (e) {
      console.warn('Admin profiles load failed', e);
    }
  }

  return Array.from(byKey.values()).sort(
    (a, b) => new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime()
  );
}

export async function deleteStudentProfileForAdmin(profileKey: string): Promise<void> {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StudentProfileData;
      if (parsed?.key === profileKey) {
        localStorage.removeItem(LOCAL_PROFILE_KEY);
      }
    }
  } catch {
    /* ignore */
  }

  if (supabaseEnabled && supabase) {
    try {
      await supabase.from('app_state').delete().eq('key', `${PROFILE_PREFIX}${profileKey}`);
    } catch (e) {
      console.warn('Delete profile failed', e);
    }
  }
}
