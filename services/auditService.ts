import { loadAppState, saveAppState, supabaseEnabled } from './supabaseService';

export interface AuditLogEntry {
  id: string;
  action: string;
  target: string;
  details?: string;
  createdAt: string;
}

const AUDIT_KEY = 'admin_audit_logs_v1';
const LOCAL_AUDIT_KEY = 'exam_admin_audit_logs_v1';

export function loadLocalAuditLogs(): AuditLogEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_AUDIT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  if (!supabaseEnabled) return loadLocalAuditLogs();
  const remote = await loadAppState<AuditLogEntry[]>(AUDIT_KEY);
  if (Array.isArray(remote)) {
    try {
      localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(remote));
    } catch {
      /* ignore */
    }
    return remote;
  }
  return loadLocalAuditLogs();
}

export async function recordAdminAuditLog(
  action: string,
  target: string,
  details?: string
): Promise<void> {
  const entry: AuditLogEntry = {
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action,
    target,
    details,
    createdAt: new Date().toISOString(),
  };
  const existing = await fetchAuditLogs();
  const next = [entry, ...existing].slice(0, 60);
  try {
    localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  if (supabaseEnabled) {
    await saveAppState(AUDIT_KEY, next);
  }
}
