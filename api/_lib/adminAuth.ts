import crypto from 'node:crypto';

// Shared admin-auth helpers for the /api functions.
// Files starting with "_" inside /api are not deployed as routes by Vercel.
//
// There are NO built-in fallbacks on purpose: if the environment is not configured
// properly, admin login is refused instead of silently using a known passcode/secret.

export const MIN_SECRET_LEN = 32;
export const MIN_PASSCODE_LEN = 8;

// Plain shape (not a discriminated union) because the project does not use strict null checks.
export interface AuthConfig {
  ok: boolean;
  secret: string;
  passcode: string;
  reason: string;
}

export function readAuthConfig(): AuthConfig {
  const secret = process.env.ADMIN_SESSION_SECRET || '';
  const passcode = process.env.ADMIN_PASSCODE || '';
  if (secret.length < MIN_SECRET_LEN) {
    return { ok: false, secret: '', passcode: '', reason: `ADMIN_SESSION_SECRET is missing or shorter than ${MIN_SECRET_LEN} chars` };
  }
  if (passcode.length < MIN_PASSCODE_LEN) {
    return { ok: false, secret: '', passcode: '', reason: `ADMIN_PASSCODE is missing or shorter than ${MIN_PASSCODE_LEN} chars` };
  }
  if (secret === passcode) {
    return { ok: false, secret: '', passcode: '', reason: 'ADMIN_SESSION_SECRET must differ from ADMIN_PASSCODE' };
  }
  return { ok: true, secret, passcode, reason: '' };
}

export function signAdminToken(secret: string, ttlMs = 12 * 60 * 60 * 1000): string {
  const exp = Date.now() + ttlMs;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${exp}.${nonce}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: unknown): boolean {
  const cfg = readAuthConfig();
  if (!cfg.ok || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp || !nonce || !sig) return false;
  const expected = crypto.createHmac('sha256', cfg.secret).update(`${expStr}.${nonce}`).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function safeEqualStrings(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// ---- Supabase (service role) -------------------------------------------------------

export function serviceEnv(): { url: string; key: string } {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return { url, key };
}

function serviceHeaders(key: string, extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...extra };
}

export async function restRequest(
  path: string,
  init: { method: string; body?: unknown; prefer?: string }
): Promise<Response> {
  const { url, key } = serviceEnv();
  if (!url || !key) throw new Error('supabase_service_not_configured');
  return fetch(url + '/rest/v1/' + path, {
    method: init.method,
    headers: serviceHeaders(key, init.prefer ? { Prefer: init.prefer } : {}),
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(10000),
  });
}

// ---- Login rate limit (durable when Supabase service role is configured) --------------
// Serverless instances do not share memory, so a Map alone resets constantly.
// Table: public.admin_login_attempts (created by supabase/001_lockdown_app_state.sql).

const WINDOW_MS = 10 * 60_000;
export const PER_IP_LIMIT = 8;
export const GLOBAL_LIMIT = 40; // all IPs together: defeats rotating IPs
const mem = new Map<string, { count: number; resetAt: number }>();

async function readAttempt(id: string): Promise<{ count: number; resetAt: number } | null> {
  const { url, key } = serviceEnv();
  if (url && key) {
    try {
      const r = await restRequest(`admin_login_attempts?id=eq.${encodeURIComponent(id)}&select=count,reset_at`, {
        method: 'GET',
      });
      if (r.ok) {
        const rows = (await r.json()) as Array<{ count: number; reset_at: string }>;
        if (!rows.length) return null;
        return { count: rows[0].count, resetAt: new Date(rows[0].reset_at).getTime() };
      }
    } catch {
      /* fall through to memory */
    }
  }
  return mem.get(id) ?? null;
}

async function writeAttempt(id: string, count: number, resetAt: number): Promise<void> {
  mem.set(id, { count, resetAt });
  const { url, key } = serviceEnv();
  if (!url || !key) return;
  try {
    await restRequest('admin_login_attempts?on_conflict=id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: { id, count, reset_at: new Date(resetAt).toISOString() },
    });
  } catch {
    /* memory copy still applies */
  }
}

export async function isLoginBlocked(ip: string): Promise<boolean> {
  const now = Date.now();
  const [mine, all] = await Promise.all([readAttempt('ip:' + ip), readAttempt('global')]);
  if (mine && now < mine.resetAt && mine.count >= PER_IP_LIMIT) return true;
  if (all && now < all.resetAt && all.count >= GLOBAL_LIMIT) return true;
  return false;
}

export async function recordLoginFailure(ip: string): Promise<void> {
  const now = Date.now();
  for (const id of ['ip:' + ip, 'global']) {
    const cur = await readAttempt(id);
    const fresh = !cur || now > cur.resetAt;
    await writeAttempt(id, fresh ? 1 : cur!.count + 1, fresh ? now + WINDOW_MS : cur!.resetAt);
  }
}

export async function clearLoginFailures(ip: string): Promise<void> {
  mem.delete('ip:' + ip);
  try {
    await restRequest(`admin_login_attempts?id=eq.${encodeURIComponent('ip:' + ip)}`, { method: 'DELETE' });
  } catch {
    /* ignore */
  }
}
