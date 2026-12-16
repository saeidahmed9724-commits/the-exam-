import crypto from 'node:crypto';

// Lets a phone that installed the site to its home screen get in.
// The web app on iOS keeps its own storage, so the gate cookie the app sends cannot be
// carried over from Safari. Instead the landing page hands out a short code that is
// valid for about 20 minutes and is checked here.

const COOKIE_NAME = 'exam_app';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const WINDOW_MS = 10 * 60 * 1000;

function gateKey(): string {
  return process.env.APP_GATE_KEY || '';
}

function bucket(back = 0): number {
  return Math.floor(Date.now() / WINDOW_MS) - back;
}

function codeFor(b: number): string {
  return crypto.createHmac('sha256', gateKey()).update('pwa-code:' + b).digest('hex').slice(0, 8).toUpperCase();
}

function sameCode(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  if (x.length !== y.length) return false;
  try {
    return crypto.timingSafeEqual(x, y);
  } catch {
    return false;
  }
}

export default async function handler(req: any, res: any) {
  if (!gateKey()) {
    return res.status(503).json({ error: 'gate not configured' });
  }

  const action = String(req.query?.action || '');

  if (action === 'issue') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ code: codeFor(bucket()), minutes: 10 });
  }

  if (action === 'redeem') {
    const raw = String(req.query?.code || req.body?.code || '');
    const code = raw.toUpperCase().replace(/[^0-9A-F]/g, '');
    if (code.length !== 8) {
      return res.status(400).json({ ok: false, error: 'code must be 8 characters' });
    }
    if (sameCode(code, codeFor(bucket())) || sameCode(code, codeFor(bucket(1)))) {
      const cookie =
        COOKIE_NAME +
        '=' +
        encodeURIComponent(gateKey()) +
        '; Path=/; Max-Age=' +
        COOKIE_MAX_AGE +
        '; HttpOnly; Secure; SameSite=Lax';
      res.setHeader('Set-Cookie', cookie);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ ok: true });
    }
    return res.status(401).json({ ok: false, error: 'code expired or wrong' });
  }

  return res.status(400).json({ error: 'unknown action' });
}
