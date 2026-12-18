import { createSign, createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { setVapidDetails, sendNotification } from 'web-push';

// FCM HTTP v1 sender.
// Auth: either the server secret (PUSH_ADMIN_SECRET) or a live admin session token
// issued by /api/admin (same HMAC scheme), so the site can fire a push right after
// the admin publishes content without asking for a secret.

function sameString(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

function adminSessionSecret() {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  const passcode = envPass.length >= 4 ? envPass : '9933';
  const s = (process.env.ADMIN_SESSION_SECRET || '').trim();
  if (s.length >= 32 && s !== passcode) return s;
  return createHash('sha256')
    .update(`${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}|${passcode}|exam-community-admin-secret-v2`)
    .digest('hex');
}

function verifyAdminSession(token) {
  const secret = adminSessionSecret();
  if (!secret || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp || !nonce || !sig) return false;
  const expected = createHmac('sha256', secret).update(`${expStr}.${nonce}`).digest('hex');
  try {
    return timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

function readServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw);
    if (!sa.client_email || !sa.private_key || !sa.project_id) return null;
    return sa;
  } catch {
    return null;
  }
}

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const enc = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const unsigned =
    enc({ alg: 'RS256', typ: 'JWT' }) +
    '.' +
    enc({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    });
  const assertion = unsigned + '.' + createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`OAuth ${res.status} ${detail.slice(0, 300)}`);
  }
  const json = await res.json();
  if (!json.access_token) throw new Error('OAuth returned no access_token');
  return json.access_token;
}

// ---- Web Push (installed web app / iPhone) -------------------------------------
// The Android APK is served by FCM above. A phone that installed the site to its home
// screen gets the same notification through Web Push. Subscriptions sit in the
// app_state table (keys starting with "webpush:"), readable/writable by the server only.

function supabaseEnv() {
  const url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  // Push subscriptions are no longer readable with the public key, so use the service role.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return { url, key };
}

async function listWebPushTargets() {
  const { url, key } = supabaseEnv();
  if (!url || !key) throw new Error('supabase_not_configured');
  const res = await fetch(url + '/rest/v1/app_state?select=key,value&key=like.webpush:*&limit=5000', {
    headers: { apikey: key, Authorization: 'Bearer ' + key },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error('storage ' + res.status);
  const rows = await res.json();
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) => row && row.value)
    .filter((v) => v && typeof v.endpoint === 'string' && v.endpoint.startsWith('https://') && v.p256dh && v.auth);
}

async function sendWebPush(title, body, link, id) {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return { skipped: 'vapid-not-configured' };
  try {
    setVapidDetails(
      process.env.VAPID_SUBJECT || 'mailto:admin@the-exam-six.vercel.app',
      publicKey,
      privateKey
    );
  } catch (e) {
    return { skipped: 'vapid-invalid', detail: String(e && e.message).slice(0, 120) };
  }

  let targets;
  try {
    targets = await listWebPushTargets();
  } catch (e) {
    return { error: String((e && e.message) || e).slice(0, 200) };
  }
  if (targets.length === 0) return { sent: 0, failed: 0, targets: 0 };

  const payload = JSON.stringify({ title, body, link, id });
  let sent = 0;
  let failed = 0;
  await Promise.all(
    targets.map(async (t) => {
      try {
        await sendNotification(
          { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          payload,
          { TTL: 86400, urgency: 'high' }
        );
        sent += 1;
      } catch (e) {
        failed += 1;
      }
    })
  );
  return { sent, failed, targets: targets.length };
}

export default async function handler(req, res) {
  const sa = readServiceAccount();

  if (req.method === 'GET') {
    return res.status(200).json({
      configured: Boolean(sa),
      project: sa ? sa.project_id : null,
      auth: 'bearer admin session token or PUSH_ADMIN_SECRET',
    });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!sa) return res.status(503).json({ error: 'Push not configured' });

  const auth = String(req.headers.authorization || '');
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const serverSecret = process.env.PUSH_ADMIN_SECRET;
  const authorized =
    (Boolean(serverSecret) && sameString(auth, 'Bearer ' + serverSecret)) || verifyAdminSession(bearer);
  if (!authorized) return res.status(401).json({ error: 'Unauthorized' });

  const n = req.body && typeof req.body === 'object' ? req.body : {};
  const title = typeof n.title === 'string' ? n.title.trim() : '';
  const body = typeof n.body === 'string' ? n.body.trim() : '';
  if (!title || !body) return res.status(400).json({ error: 'title and body are required' });
  if (title.length > 200 || body.length > 2000) return res.status(400).json({ error: 'title or body too long' });

  const id =
    typeof n.id === 'string' && n.id.trim() ? n.id.trim().slice(0, 80) : `push_${Date.now()}`;
  const link = typeof n.link === 'string' ? n.link.trim().slice(0, 500) : '';
  const deviceToken = typeof n.token === 'string' ? n.token.trim() : '';

  const message = {
    ...(deviceToken ? { token: deviceToken } : { topic: 'all' }),
    notification: { title, body },
    data: { id, title, body, link },
    android: {
      priority: 'HIGH',
      ttl: '86400s',
      notification: { channel_id: 'exam_default', sound: 'default', default_vibrate_timings: true },
    },
  };

  try {
    const accessToken = await getAccessToken(sa);
    const result = await fetch(
      `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
      {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
        signal: AbortSignal.timeout(10000),
      }
    );
    const text = await result.text().catch(() => '');
    if (!result.ok) {
      console.error('FCM send failed', result.status, text.slice(0, 500));
      return res.status(502).json({ error: `FCM ${result.status}`, detail: text.slice(0, 300) });
    }
    let name = '';
    try {
      name = JSON.parse(text).name || '';
    } catch {
      /* ignore */
    }
    let webPush;
    try {
      webPush = await sendWebPush(title, body, link, id);
    } catch (e) {
      webPush = { error: String((e && e.message) || e).slice(0, 200) };
    }
    return res.status(200).json({
      accepted: true,
      target: deviceToken ? 'token' : 'topic:all',
      message: name,
      webPush,
    });
  } catch (e) {
    console.error('Push failed', e && e.message);
    return res.status(502).json({ error: 'FCM send failed', detail: String((e && e.message) || e).slice(0, 300) });
  }
}
