/**
 * Device sessions, per browser, linked to the student.
 *
 * Everything here is fire-and-forget: the caller never awaits it, a failure is
 * swallowed, and nothing in the exam path depends on it. The browser keeps a
 * random id in localStorage (see getBrowserId) so the same browser is one row
 * across network changes, IP changes and reloads; a cleared browser is a new
 * row and is never recovered by fingerprinting.
 *
 * What is exact and what is not:
 *   - Android: model comes from User-Agent Client Hints or the UA string -> exact
 *   - iPhone/iPad: Safari exposes no hardware model -> candidates only, method
 *     'estimated'; the admin panel shows those as an estimate
 *   - Desktop: browser + OS -> exact as a platform, no hardware model
 */

import { supabase } from './supabaseService';
import { StudentIdentity } from './registrationService';
import { getBrowserId, readDeviceFacts, DeviceFacts } from './deviceInfo';
import { profileKeyOf } from './profileService';
import { cachedTelemetryIp } from './visitorLogService';

export interface DeviceSessionRow {
  browserId: string;
  manufacturer: string;
  modelExact: string | null;
  modelCandidates: string[];
  detectionMethod: string;
  deviceType: string;
  os: string;
  osVersion: string;
  browser: string;
  browserVersion: string;
  screenW: number | null;
  screenH: number | null;
  dpr: number | null;
  ipFirst: string | null;
  ipLast: string | null;
  firstSeen: string;
  lastSeen: string;
  sessionCount: number;
  examCount: number;
  lastExamId: string | null;
  lastExamStarted: string | null;
}

export interface DeviceFlags {
  newBrowser: boolean;
  concurrentSessions: boolean;
  sameExamTwoSessions: boolean;
  sessionChangedMidExam: boolean;
}

let reportedThisLoad = false;
let factsPromise: Promise<DeviceFacts> | null = null;

function factsOnce(): Promise<DeviceFacts> {
  if (!factsPromise) factsPromise = readDeviceFacts().catch(() => null as unknown as DeviceFacts);
  return factsPromise;
}

/** One call per page load. Safe to call more often: it only counts once. */
export function reportDeviceSession(identity: StudentIdentity | null): void {
  if (!identity || !supabase) return;
  const fresh = !reportedThisLoad;
  if (!fresh) return;
  reportedThisLoad = true;
  void (async () => {
    try {
      const [facts, browserId] = [await factsOnce(), getBrowserId()];
      if (!facts || !browserId) return;
      await supabase.rpc('device_session_report', {
        p_profile_key: profileKeyOf(identity),
        p_browser_id: browserId,
        p_facts: {
          manufacturer: facts.manufacturer,
          modelExact: facts.modelExact,
          modelCandidates: facts.modelCandidates,
          detectionMethod: facts.detectionMethod,
          deviceType: facts.deviceType,
          os: facts.os,
          osVersion: facts.osVersion,
          browser: facts.browser,
          browserVersion: facts.browserVersion,
          screenW: facts.screenW,
          screenH: facts.screenH,
          dpr: facts.dpr,
          userAgent: facts.userAgent,
        },
        p_ip: cachedTelemetryIp() || null,
        p_student_id: identity.id || null,
        p_new_session: true,
      });
    } catch {
      /* device recording must never affect the exam */
    }
  })();
}

/** Counts an exam against the browser it was taken on. */
export function reportDeviceExam(
  identity: StudentIdentity | null,
  examId: string,
  phase: 'start' | 'end'
): void {
  if (!identity || !supabase) return;
  void (async () => {
    try {
      const browserId = getBrowserId();
      if (!browserId) return;
      await supabase.rpc('device_exam_report', {
        p_profile_key: profileKeyOf(identity),
        p_browser_id: browserId,
        p_exam_id: examId,
        p_phase: phase,
      });
    } catch {
      /* ignore */
    }
  })();
}

/** Admin only: every browser this student has used, plus the review flags. */
export async function fetchStudentDevices(
  accessKey: string,
  studentId: string | null,
  profileKey?: string
): Promise<{ sessions: DeviceSessionRow[]; flags: DeviceFlags } | null> {
  if (!supabase || !accessKey || (!studentId && !profileKey)) return null;
  try {
    const { data, error } = await supabase.rpc('admin_student_devices', {
      p_key: accessKey,
      p_student_id: studentId || null,
      p_profile_key: profileKey || null,
    });
    if (error) return null;
    const payload = data as { sessions?: DeviceSessionRow[]; flags?: DeviceFlags } | null;
    return {
      sessions: Array.isArray(payload?.sessions) ? payload!.sessions : [],
      flags: {
        newBrowser: Boolean(payload?.flags?.newBrowser),
        concurrentSessions: Boolean(payload?.flags?.concurrentSessions),
        sameExamTwoSessions: Boolean(payload?.flags?.sameExamTwoSessions),
        sessionChangedMidExam: Boolean(payload?.flags?.sessionChangedMidExam),
      },
    };
  } catch {
    return null;
  }
}
