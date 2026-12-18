import { z } from 'zod';
import { readAuthConfig, verifyAdminToken, serviceEnv } from './_lib/adminAuth.js';

// Admin-only signed upload URLs for Supabase Storage.
//
// The file itself never passes through this function: the admin's browser
// uploads it straight to the storage bucket with the signed token, so videos
// and PDFs are not limited by the Vercel request body size. The bucket stays
// public-read with no anon write access; the only way to mint an upload URL is
// this endpoint, and it requires a valid admin session token.

const BUCKET = 'exam-files';
const MAX_BYTES = 50 * 1024 * 1024; // matches the bucket's file_size_limit
const ALLOWED_MIME = /^(image\/|video\/|audio\/|application\/pdf|application\/octet-stream)/i;

const SignSchema = z.object({
  action: z.literal('sign'),
  token: z.string().min(10).max(256),
  fileName: z.string().min(1).max(200),
  contentType: z.string().max(120).optional(),
  size: z.number().int().nonnegative().optional(),
});

const RequestSchema = z.discriminatedUnion('action', [SignSchema]);

function safeName(name: string): string {
  const base = (name.split(/[\\/]/).pop() || 'file').trim() || 'file';
  return base.replace(/[^A-Za-z0-9._-]/g, '_').slice(-120);
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const cfg = readAuthConfig();
  const { url, key: serviceKey } = serviceEnv();
  if (!cfg.ok || !url || !serviceKey) {
    console.error('[upload] misconfigured:', cfg.ok ? 'service role key / url missing' : cfg.reason);
    return res.status(503).json({ ok: false, error: 'إعدادات السيرفر غير مكتملة' });
  }

  const parsed = RequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'طلب غير صالح' });
  }
  if (!verifyAdminToken(parsed.data.token)) {
    return res.status(401).json({ ok: false, error: 'انتهت جلسة الإدارة، سجل دخول مرة أخرى' });
  }

  const { fileName, contentType, size } = parsed.data;
  const type = (contentType || '').toLowerCase();
  if (type && !ALLOWED_MIME.test(type)) {
    return res.status(415).json({ ok: false, error: 'نوع الملف غير مدعوم' });
  }
  if (typeof size === 'number' && size > MAX_BYTES) {
    return res.status(413).json({ ok: false, error: 'الملف أكبر من 50 ميجا' });
  }

  const day = new Date().toISOString().slice(0, 10);
  const path = `uploads/${day}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName(fileName)}`;

  try {
    const r = await fetch(`${url}/storage/v1/object/upload/sign/${BUCKET}/${path}`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: 'Bearer ' + serviceKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: 7200 }),
      signal: AbortSignal.timeout(10000),
    });

    if (!r.ok) {
      console.error('[upload] sign failed', r.status, (await r.text().catch(() => '')).slice(0, 300));
      return res.status(502).json({ ok: false, error: 'تعذر تجهيز الرفع' });
    }

    const data: any = await r.json().catch(() => ({}));
    let uploadToken = typeof data?.token === 'string' ? data.token : '';
    if (!uploadToken && typeof data?.url === 'string') {
      const q = data.url.split('?')[1] || '';
      uploadToken = new URLSearchParams(q).get('token') || '';
    }
    if (!uploadToken) {
      console.error('[upload] sign response had no token');
      return res.status(502).json({ ok: false, error: 'تعذر تجهيز الرفع' });
    }

    return res.status(200).json({
      ok: true,
      bucket: BUCKET,
      path,
      token: uploadToken,
      publicUrl: `${url}/storage/v1/object/public/${BUCKET}/${path}`,
    });
  } catch (e) {
    console.error('[upload] error', e);
    return res.status(502).json({ ok: false, error: 'تعذر الاتصال بالتخزين' });
  }
}
