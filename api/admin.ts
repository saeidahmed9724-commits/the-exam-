import crypto from 'crypto';
import { z } from 'zod';

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function getSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSCODE || 'exam-community-secret-v1';
}

function getAdminPasscode(): string {
  return process.env.ADMIN_PASSCODE || '9933';
}

function signToken(ttlMs = 12 * 60 * 60 * 1000): string {
  const exp = Date.now() + ttlMs;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${exp}.${nonce}`;
  const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifyToken(token: unknown): boolean {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp || !nonce || !sig) return false;
  const expected = crypto
    .createHmac('sha256', getSecret())
    .update(`${expStr}.${nonce}`)
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

const LoginSchema = z.object({
  action: z.literal('login'),
  passcode: z.string().min(1).max(64),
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

const RequestSchema = z.discriminatedUnion('action', [
  LoginSchema,
  VerifySchema,
  SendPushSchema,
]);

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const parsed = RequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'طلب غير صالح' });
  }

  const ip =
    String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon')
      .split(',')[0]
      .trim();

  if (parsed.data.action === 'login') {
    const now = Date.now();
    const cur = loginAttempts.get(ip);
    if (cur && now < cur.resetAt && cur.count >= 8) {
      return res.status(429).json({
        ok: false,
        error: 'تم حظر المحاولات مؤقتاً بسبب كثرة المحاولات الخاطئة. حاول بعد 10 دقائق.',
      });
    }

    const expectedPass = getAdminPasscode();
    const supplied = parsed.data.passcode.trim();
    const a = Buffer.from(supplied);
    const b = Buffer.from(expectedPass);
    const match = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!match) {
      const nextCount = !cur || now > cur.resetAt ? 1 : cur.count + 1;
      loginAttempts.set(ip, { count: nextCount, resetAt: now + 10 * 60_000 });
      return res.status(401).json({ ok: false, error: 'كلمة المرور خاطئة' });
    }

    loginAttempts.delete(ip);
    const token = signToken();
    return res.status(200).json({ ok: true, token });
  }

  if (parsed.data.action === 'verify') {
    return res.status(200).json({ ok: verifyToken(parsed.data.token) });
  }

  if (parsed.data.action === 'send_push') {
    if (!verifyToken(parsed.data.token)) {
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
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Key ${osKey}`,
        },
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
}
