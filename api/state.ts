import { z } from 'zod';
import { readAuthConfig, verifyAdminToken, serviceEnv, restRequest } from './_lib/adminAuth.js';

// Admin-only writes to public.app_state.
// The browser's public (anon) key can no longer write these keys (see
// supabase/001_lockdown_app_state.sql); writes arrive here with an admin session
// token and are performed with the service role key, which never leaves the server.

const KEY_RE = /^[A-Za-z0-9_:.\-]{1,200}$/;
const MAX_VALUE_BYTES = 4_000_000; // Vercel request body limit is ~4.5 MB
const RESERVED_PREFIXES = ['webpush:']; // push subscriptions are managed by /api/push-subscribe only

const SetSchema = z.object({
  action: z.literal('set'),
  token: z.string().min(10).max(256),
  key: z.string().regex(KEY_RE),
  value: z.json(),
});

const DeleteSchema = z.object({
  action: z.literal('delete'),
  token: z.string().min(10).max(256),
  key: z.string().regex(KEY_RE),
});

const RequestSchema = z.discriminatedUnion('action', [SetSchema, DeleteSchema]);

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const cfg = readAuthConfig();
  const { url, key: serviceKey } = serviceEnv();
  if (!cfg.ok || !url || !serviceKey) {
    console.error('[state] misconfigured:', cfg.ok ? 'service role key / url missing' : cfg.reason);
    return res.status(503).json({ ok: false, error: 'إعدادات السيرفر غير مكتملة' });
  }

  const parsed = RequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'طلب غير صالح' });
  }
  if (!verifyAdminToken(parsed.data.token)) {
    return res.status(401).json({ ok: false, error: 'انتهت جلسة الإدارة، سجل دخول مرة أخرى' });
  }

  const { key } = parsed.data;
  if (RESERVED_PREFIXES.some((p) => key.startsWith(p))) {
    return res.status(403).json({ ok: false, error: 'مفتاح محجوز' });
  }

  try {
    if (parsed.data.action === 'set') {
      const size = Buffer.byteLength(JSON.stringify(parsed.data.value));
      if (size > MAX_VALUE_BYTES) {
        return res.status(413).json({ ok: false, error: 'القيمة كبيرة جداً' });
      }
      const r = await restRequest('app_state?on_conflict=key', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: { key, value: parsed.data.value, updated_at: new Date().toISOString() },
      });
      if (!r.ok) {
        console.error('[state] set failed', r.status, (await r.text().catch(() => '')).slice(0, 200));
        return res.status(502).json({ ok: false, error: 'فشل الحفظ' });
      }
      return res.status(200).json({ ok: true });
    }

    const r = await restRequest(`app_state?key=eq.${encodeURIComponent(key)}`, { method: 'DELETE' });
    if (!r.ok) {
      console.error('[state] delete failed', r.status);
      return res.status(502).json({ ok: false, error: 'فشل الحذف' });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[state] error', e);
    return res.status(502).json({ ok: false, error: 'تعذر الاتصال بقاعدة البيانات' });
  }
}
