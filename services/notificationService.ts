import { AppNotification, NotificationLevel } from '../types';
import { loadAppState, saveAppState, supabaseEnabled } from './supabaseService';

const LATEST_KEY = 'latest_notification';
const HISTORY_KEY = 'notification_history';
const SEEN_IDS_STORAGE = 'exam_seen_notification_ids';
const ONESIGNAL_STORAGE = 'exam_admin_onesignal_cfg';

export interface OneSignalAdminConfig {
  appId: string;
  restApiKey: string;
}

declare global {
  interface Window {
    AndroidBridge?: {
      showNotification?: (id: string, title: string, body: string, link: string) => void;
      saveSupabaseConfig?: (url: string, anonKey: string) => void;
      getAppVersion?: () => string;
    };
  }
}

export function getSeenNotificationIds(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_IDS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markNotificationSeen(id: string): void {
  const existing = getSeenNotificationIds();
  if (existing.includes(id)) return;
  const next = [id, ...existing].slice(0, 50);
  try {
    localStorage.setItem(SEEN_IDS_STORAGE, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalNotificationHistory(): AppNotification[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function fetchNotificationHistory(): Promise<AppNotification[]> {
  if (!supabaseEnabled) return loadLocalNotificationHistory();
  const remote = await loadAppState<AppNotification[]>(HISTORY_KEY);
  if (Array.isArray(remote)) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(remote));
    } catch {
      // ignore
    }
    return remote;
  }
  return loadLocalNotificationHistory();
}

export async function fetchLatestNotification(): Promise<AppNotification | null> {
  if (!supabaseEnabled) {
    try {
      const raw = localStorage.getItem(LATEST_KEY);
      return raw ? (JSON.parse(raw) as AppNotification) : null;
    } catch {
      return null;
    }
  }
  const remote = await loadAppState<AppNotification | null>(LATEST_KEY);
  if (remote && remote.id) {
    try {
      localStorage.setItem(LATEST_KEY, JSON.stringify(remote));
    } catch {
      // ignore
    }
    return remote;
  }
  return null;
}

export function loadOneSignalAdminConfig(): OneSignalAdminConfig {
  try {
    const raw = localStorage.getItem(ONESIGNAL_STORAGE);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      appId: typeof parsed.appId === 'string' ? parsed.appId : '',
      restApiKey: typeof parsed.restApiKey === 'string' ? parsed.restApiKey : '',
    };
  } catch {
    return { appId: '', restApiKey: '' };
  }
}

export function saveOneSignalAdminConfig(cfg: OneSignalAdminConfig): void {
  try {
    localStorage.setItem(ONESIGNAL_STORAGE, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function triggerDeviceNotification(n: AppNotification): void {
  // 1) Native Android APK Bridge (instant system tray notification)
  try {
    window.AndroidBridge?.showNotification?.(n.id, n.title, n.body, n.link || '');
  } catch {
    // ignore
  }

  // 2) Web Browser Notification API (if user enabled notifications)
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(n.title, {
        body: n.body,
        icon: '/logo-icon.png',
        badge: '/logo-icon.png',
        tag: `exam-notif-${n.id}`,
      });
    }
  } catch {
    // ignore (e.g. mobile browsers requiring SW registration for Notification)
  }
}

export async function broadcastNotification(params: {
  title: string;
  body: string;
  level: NotificationLevel;
  link?: string;
}): Promise<{ notification: AppNotification; oneSignalSent: boolean; oneSignalError?: string }> {
  const notification: AppNotification = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: params.title.trim(),
    body: params.body.trim(),
    level: params.level,
    link: params.link?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  const existing = await fetchNotificationHistory();
  const nextHistory = [notification, ...existing].slice(0, 25);

  try {
    localStorage.setItem(LATEST_KEY, JSON.stringify(notification));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
  } catch {
    // ignore
  }

  if (supabaseEnabled) {
    await Promise.all([
      saveAppState(LATEST_KEY, notification),
      saveAppState(HISTORY_KEY, nextHistory),
    ]);
  }

  // Server-side FCM; secret is entered per send, never bundled or stored.
  const secret = window.prompt('مفتاح إرسال Firebase الخاص بالإدارة (اتركه فارغاً للحفظ فقط)');
  if (secret) {
    try {
      const res = await fetch('/api/push', {method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${secret}`}, body:JSON.stringify(notification)});
      return {notification, oneSignalSent: res.ok, oneSignalError: res.ok ? undefined : `FCM HTTP ${res.status}`};
    } catch { return {notification, oneSignalSent:false, oneSignalError:'FCM connection failed'}; }
  }
  // Optional OneSignal Web/Push broadcast if configured locally by admin
  let oneSignalSent = false;
  let oneSignalError: string | undefined;
  const osCfg = loadOneSignalAdminConfig();
  if (osCfg.appId.trim() && osCfg.restApiKey.trim()) {
    try {
      const res = await fetch('https://api.onesignal.com/notifications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Key ${osCfg.restApiKey.trim()}`,
        },
        body: JSON.stringify({
          app_id: osCfg.appId.trim(),
          included_segments: ['All'],
          headings: { en: notification.title, ar: notification.title },
          contents: { en: notification.body, ar: notification.body },
          ...(notification.link ? { url: notification.link } : {}),
        }),
      });
      if (res.ok) {
        oneSignalSent = true;
      } else {
        const errText = await res.text();
        oneSignalError = `OneSignal HTTP ${res.status}: ${errText.slice(0, 120)}`;
      }
    } catch (e: any) {
      oneSignalError = e?.message || 'OneSignal request failed';
    }
  }

  return { notification, oneSignalSent, oneSignalError };
}

export async function deleteNotificationFromHistory(id: string): Promise<AppNotification[]> {
  const existing = await fetchNotificationHistory();
  const nextHistory = existing.filter((item) => item.id !== id);
  const nextLatest = nextHistory[0] ?? null;

  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
    if (nextLatest) {
      localStorage.setItem(LATEST_KEY, JSON.stringify(nextLatest));
    } else {
      localStorage.removeItem(LATEST_KEY);
    }
  } catch {
    // ignore
  }

  if (supabaseEnabled) {
    await Promise.all([
      saveAppState(HISTORY_KEY, nextHistory),
      saveAppState(LATEST_KEY, nextLatest),
    ]);
  }
  return nextHistory;
}
