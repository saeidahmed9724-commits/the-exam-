import crypto from 'node:crypto';

// Stores a Web Push subscription for the installed web app (iPhone / any browser with Push).
// Rows live in the same public key/value table the app already uses (app_state), under
// keys starting with "webpush:".
//
// Known limitation, on purpose and reported to the owner: that table is writable by the
// site's public key, so the subscription list is readable by anyone who has the site's
// own public key. It is the only storage available without a schema change.

const KEY_PREFIX = 'webpush:';

function supabaseEnv() {
  const url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
  return { url, key };
}

export default async function handler(req: any, res: any) {
  const publicKey = process.env.VAPID_PUBLIC_KEY || '';

  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ key: publicKey, configured: Boolean(publicKey) });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let body: any = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  const sub = body && typeof body === 'object' ? body.subscription || body : null;
  const endpoint = String(sub?.endpoint || '').trim();
  const keys = sub?.keys || {};
  const p256dh = String(keys.p256dh || '').trim();
  const auth = String(keys.auth || '').trim();

  if (!endpoint.startsWith('https://') || endpoint.length > 1500) {
    return res.status(400).json({ error: 'bad endpoint' });
  }
  if (!p256dh || !auth || p256dh.length > 200 || auth.length > 100) {
    return res.status(400).json({ error: 'bad keys' });
  }

  const { url, key } = supabaseEnv();
  if (!url || !key) return res.status(503).json({ error: 'storage not configured' });

  const id = crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32);
  const row = {
    key: KEY_PREFIX + id,
    value: {
      endpoint,
      p256dh,
      auth,
      ua: String(req.headers['user-agent'] || '').slice(0, 300),
      at: new Date().toISOString(),
    },
    updated_at: new Date().toISOString(),
  };

  try {
    const r = await fetch(url + '/rest/v1/app_state', {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) {
      const detail = await r.text().catch(() => '');
      return res.status(503).json({ error: 'storage failed', detail: detail.slice(0, 200) });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(503).json({ error: 'storage failed', detail: String((e as Error)?.message || e).slice(0, 200) });
  }
}
