import { ClientTelemetryInfo, GeneralVisitorRecord } from '../types';
import { loadAppState, saveAppState, supabaseEnabled } from './supabaseService';
import { StudentIdentity } from './registrationService';
import { isTestName } from './testIdentity';

export const VISITOR_LOG_KEY = 'visitor_telemetry_log_v1';
const LOCAL_VISITOR_ID_KEY = 'exam_visitor_uuid_v1';
const LOCAL_VISITOR_LOG_KEY = 'exam_visitor_log_cache_v1';
const SESSION_TELEMETRY_CACHE_KEY = 'exam_session_telemetry_v1';
const MAX_VISITOR_RECORDS = 180;

let cachedServerMetaPromise: Promise<Partial<ClientTelemetryInfo>> | null = null;

function detectOS(ua: string): string {
  if (/android\s*([0-9.]+)?/i.test(ua)) {
    const m = ua.match(/android\s*([0-9.]+)/i);
    return m ? `Android ${m[1]}` : 'Android';
  }
  if (/iphone|ipad|ipod/i.test(ua)) {
    const m = ua.match(/OS\s+([0-9_]+)/i);
    return m ? `iOS ${m[1].replace(/_/g, '.')}` : 'iOS';
  }
  if (/windows nt 10\.0/i.test(ua)) return 'Windows 10/11';
  if (/windows nt/i.test(ua)) return 'Windows';
  if (/mac os x\s*([0-9_]+)?/i.test(ua)) return 'macOS';
  if (/linux/i.test(ua)) return 'Linux';
  return 'نظام غير محدد';
}

function detectBrowser(ua: string, isApk: boolean): string {
  if (isApk) return 'تطبيق الأندرويد (APK)';
  if (/edg\//i.test(ua)) return 'Microsoft Edge';
  if (/opr\/|opera/i.test(ua)) return 'Opera';
  if (/samsungbrowser/i.test(ua)) return 'Samsung Internet';
  if (/firefox|fxios/i.test(ua)) return 'Firefox';
  if (/crios|chrome/i.test(ua) && !/edg\//i.test(ua)) return 'Chrome';
  if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) return 'Safari';
  return 'متصفح غير محدد';
}

function detectDeviceSummary(ua: string, isApk: boolean): string {
  if (/android/i.test(ua)) return isApk ? '📱 تطبيق الأندرويد' : '📱 موبايل أندرويد';
  if (/iphone|ipad|ipod/i.test(ua)) return '📱 آيفون / آيباد';
  if (/windows/i.test(ua)) return '💻 كمبيوتر (Windows)';
  if (/macintosh|mac os/i.test(ua)) return '💻 ماك (Mac)';
  return '🌐 متصفح';
}

export function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(LOCAL_VISITOR_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(LOCAL_VISITOR_ID_KEY, generated);
    return generated;
  } catch {
    return `v_${Date.now().toString(36)}`;
  }
}

export function collectLocalClientSignals(): ClientTelemetryInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isApk =
    typeof window !== 'undefined' &&
    (typeof (window as unknown as { AndroidBridge?: unknown }).AndroidBridge !== 'undefined' ||
      /; wv\)/i.test(ua));

  let screenStr: string | undefined;
  if (typeof window !== 'undefined' && window.screen) {
    const dpr = Math.round((window.devicePixelRatio || 1) * 10) / 10;
    screenStr = `${window.screen.width}×${window.screen.height}${dpr > 1 ? ` @${dpr}x` : ''}`;
  }

  let tz: string | undefined;
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    /* ignore */
  }

  const conn =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as { connection?: { effectiveType?: string } }).connection
      : undefined;

  let refHost = 'دخول مباشر';
  if (typeof document !== 'undefined' && document.referrer) {
    try {
      const u = new URL(document.referrer);
      if (typeof window !== 'undefined' && u.host !== window.location.host) {
        refHost = u.host;
      }
    } catch {
      refHost = document.referrer.slice(0, 80);
    }
  }

  return {
    deviceLabel: detectDeviceSummary(ua, isApk),
    os: detectOS(ua),
    browser: detectBrowser(ua, isApk),
    screen: screenStr,
    language: typeof navigator !== 'undefined' ? navigator.language : undefined,
    timezone: tz,
    networkType: conn?.effectiveType ? conn.effectiveType.toUpperCase() : undefined,
    referrer: isApk ? 'تطبيق الأندرويد APK' : refHost,
    isApk,
    collectedAt: new Date().toISOString(),
  };
}

export async function fetchServerVisitMeta(): Promise<Partial<ClientTelemetryInfo>> {
  try {
    const cached = sessionStorage.getItem(SESSION_TELEMETRY_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as Partial<ClientTelemetryInfo>;
      if (parsed && parsed.ip) return parsed;
    }
  } catch {
    /* ignore */
  }

  if (!cachedServerMetaPromise) {
    cachedServerMetaPromise = fetch('/api/visit', { method: 'GET' })
      .then(async (res) => {
        if (!res.ok) return {};
        const data = (await res.json()) as {
          ip?: string;
          country?: string;
          region?: string;
          city?: string;
          timezone?: string;
        };
        const meta: Partial<ClientTelemetryInfo> = {
          ip: typeof data.ip === 'string' ? data.ip : undefined,
          country: typeof data.country === 'string' ? data.country : undefined,
          region: typeof data.region === 'string' ? data.region : undefined,
          city: typeof data.city === 'string' ? data.city : undefined,
          timezone: typeof data.timezone === 'string' ? data.timezone : undefined,
        };
        try {
          if (meta.ip) sessionStorage.setItem(SESSION_TELEMETRY_CACHE_KEY, JSON.stringify(meta));
        } catch {
          /* ignore */
        }
        return meta;
      })
      .catch(() => ({}));
  }

  return cachedServerMetaPromise;
}

export async function collectFullTelemetry(): Promise<ClientTelemetryInfo> {
  const local = collectLocalClientSignals();
  const server = await fetchServerVisitMeta();
  return {
    ...local,
    ...(server.ip ? { ip: server.ip } : {}),
    ...(server.country ? { country: server.country } : {}),
    ...(server.region ? { region: server.region } : {}),
    ...(server.city ? { city: server.city } : {}),
    ...(server.timezone && !local.timezone ? { timezone: server.timezone } : {}),
    collectedAt: new Date().toISOString(),
  };
}

export function loadLocalVisitorLog(): GeneralVisitorRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_VISITOR_LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function fetchAllGeneralVisitors(): Promise<GeneralVisitorRecord[]> {
  if (!supabaseEnabled) return loadLocalVisitorLog();
  const remote = await loadAppState<GeneralVisitorRecord[]>(VISITOR_LOG_KEY);
  if (Array.isArray(remote)) {
    try {
      localStorage.setItem(LOCAL_VISITOR_LOG_KEY, JSON.stringify(remote));
    } catch {
      /* ignore */
    }
    return remote;
  }
  return loadLocalVisitorLog();
}

export async function recordGeneralVisitorEntry(
  identity: StudentIdentity | null,
  bumpVisit: boolean
): Promise<ClientTelemetryInfo> {
  // Test accounts are left out of the visitor log as well.
  if (isTestName(identity?.name)) return collectFullTelemetry();
  const visitorId = getOrCreateVisitorId();
  const telemetry = await collectFullTelemetry();
  const now = new Date().toISOString();

  const existingList = supabaseEnabled
    ? (await loadAppState<GeneralVisitorRecord[]>(VISITOR_LOG_KEY)) || loadLocalVisitorLog()
    : loadLocalVisitorLog();

  const idx = existingList.findIndex((r) => r.visitorId === visitorId);
  const prev = idx >= 0 ? existingList[idx] : null;
  const updated: GeneralVisitorRecord = {
    visitorId,
    studentName: identity?.name || prev?.studentName,
    studentCommittee: identity?.committee || prev?.studentCommittee,
    visits: prev ? (bumpVisit ? (prev.visits || 1) + 1 : prev.visits || 1) : 1,
    firstSeen: prev?.firstSeen || now,
    lastSeen: now,
    telemetry,
  };

  const nextList = [updated, ...existingList.filter((r) => r.visitorId !== visitorId)].slice(
    0,
    MAX_VISITOR_RECORDS
  );

  try {
    localStorage.setItem(LOCAL_VISITOR_LOG_KEY, JSON.stringify(nextList));
  } catch {
    /* ignore */
  }
  if (supabaseEnabled) {
    void saveAppState(VISITOR_LOG_KEY, nextList);
  }
  return telemetry;
}

function getCairoDayKey(isoOrDate: string | Date): string {
  try {
    const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d);
  } catch {
    return '';
  }
}

export function countTodayVisitors(records: GeneralVisitorRecord[]): number {
  const todayKey = getCairoDayKey(new Date());
  if (!todayKey || !Array.isArray(records)) return 0;
  return records.filter((r) => r?.lastSeen && getCairoDayKey(r.lastSeen) === todayKey).length;
}

export async function fetchTodayVisitorsCount(): Promise<number> {
  const list = await fetchAllGeneralVisitors();
  return Math.max(1, countTodayVisitors(list));
}

/** The IP this session already learned from the server, when it is cached. */
export function cachedTelemetryIp(): string {
  try {
    const raw = sessionStorage.getItem(SESSION_TELEMETRY_CACHE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { ip?: string } | null;
    return typeof parsed?.ip === 'string' ? parsed.ip : '';
  } catch {
    return '';
  }
}
