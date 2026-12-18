import { z } from 'zod';
import {
  readAuthConfig,
  signAdminToken,
  verifyAdminToken,
  safeEqualStrings,
  isLoginBlocked,
  recordLoginFailure,
  clearLoginFailures,
} from './_lib/adminAuth.js';

const LoginSchema = z.object({
  action: z.literal('login'),
  passcode: z.string().min(1).max(128),
});

const VerifySchema = z.object({
  action: z.literal('verify'),
  token: z.string().min(10).max(256),
});

const SendPushSchema = z.object({
  action: z.literal('send_push'),
  token: z.string().min(10).max(256),
  title: z.string().trim().min(1).max(180),
  body: z.string().trim().min(1).max(1500),
  link: z.string().max(500).optional(),
});

const RequestSchema = z.discriminatedUnion('action', [LoginSchema, VerifySchema, SendPushSchema]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cfg = readAuthConfig();
  if (!cfg.ok) {
    // Refuse to run with missing/weak configuration instead of using a default passcode.
    console.error('[admin] misconfigured:', cfg.reason);
    return res.status(503).json({ ok: false, error: 'إعدادات الإدارة غير مكتملة على السيرفر' });
  }

  const parsed = RequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'طلب غير صالح' });
  }

  const ip =
    String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon')
      .split(',')[0]
      .trim()
      .slice(0, 80) || 'anon';

  if (parsed.data.action === 'login') {
    if (await isLoginBlocked(ip)) {
      return res.status(429).json({
        ok: false,
        error: 'تم حظر المحاولات مؤقتاً بسبب كثرة المحاولات الخاطئة. حاول بعد 10 دقائق.',
      });
    }

    const supplied = parsed.data.passcode.trim();
    if (!safeEqualStrings(supplied, cfg.passcode)) {
      await recordLoginFailure(ip);
      await sleep(400);
      return res.status(401).json({ ok: false, error: 'كلمة المرور خاطئة' });
    }

    await clearLoginFailures(ip);
    return res.status(200).json({ ok: true, token: signAdminToken(cfg.secret) });
  }

  if (parsed.data.action === 'verify') {
    return res.status(200).json({ ok: verifyAdminToken(parsed.data.token) });
  }

  // send_push
  if (!verifyAdminToken(parsed.data.token)) {
    return res.status(401).json({ ok: false, error: 'انتهت جلسة الإدارة، سجل دخول مرة أخرى' });
  }
  const osAppId = process.env.ONESIGNAL_APP_ID;
  const osKey = process.env.ONESIGNAL_REST_API_KEY;
  if (!osAppId || !osKey) {
    return res.status(200).json({ ok: true, oneSignalSent: false });
  }
  try {
    const osRes = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Key ${osKey}` },
      body: JSON.stringify({
        app_id: osAppId,
        included_segments: ['All'],
        headings: { en: parsed.data.title, ar: parsed.data.title },
        contents: { en: parsed.data.body, ar: parsed.data.body },
        ...(parsed.data.link ? { url: parsed.data.link } : {}),
      }),
    });
    return res.status(200).json({ ok: true, oneSignalSent: osRes.ok });
  } catch {
    return res.status(200).json({ ok: true, oneSignalSent: false });
  }
}
