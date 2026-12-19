import { next } from '@vercel/functions';
import crypto from 'node:crypto';

export const config = {
  runtime: 'nodejs',
};

const COOKIE_NAME = 'exam_app';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const APK_URL =
  'https://github.com/saeidahmed9724-commits/the-exam-/releases/latest/download/EXAM-COMMUNITY-latest.apk';

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) return false;
  try {
    return crypto.timingSafeEqual(ab, bb);
  } catch {
    return false;
  }
}

function readCookie(header: string | null): string {
  if (!header) return '';
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== COOKIE_NAME) continue;
    try {
      return decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      return part.slice(eq + 1).trim();
    }
  }
  return '';
}

const SHARE_ICON = `<svg class="share" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3.2l4.2 4.2-1.5 1.5-1.7-1.7v8.3h-2V7.2L9.3 8.9 7.8 7.4 12 3.2z" fill="#FF6B6B"/><path d="M5 11.5h2v7h10v-7h2v9H5v-9z" fill="#FF6B6B"/></svg>`;

function page(): string {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#0D0102" />
<meta name="robots" content="noindex" />
<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
<title>EXAM COMMUNITY — التطبيق</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { min-height: 100%; }
  body {
    background: #0D0102;
    color: #F5EDED;
    font-family: "Cairo", "Segoe UI", "Tahoma", system-ui, -apple-system, sans-serif;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 26px 18px calc(26px + env(safe-area-inset-bottom));
    background-image:
      radial-gradient(circle at 50% 0%, rgba(255, 75, 75, 0.20), transparent 58%),
      radial-gradient(circle at 50% 100%, rgba(255, 75, 75, 0.10), transparent 55%);
    text-align: center;
  }
  .card {
    width: 100%;
    max-width: 430px;
    background: rgba(26, 4, 6, 0.78);
    border: 1px solid rgba(255, 75, 75, 0.32);
    border-radius: 26px;
    padding: 30px 22px 24px;
    box-shadow: 0 24px 70px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  }
  .logo { width: 92px; height: 92px; margin: 0 auto 16px; display: block; border-radius: 24px; }
  h1 { font-size: 21px; font-weight: 900; letter-spacing: -0.2px; }
  p.lead { margin-top: 9px; font-size: 14.5px; line-height: 1.75; color: rgba(245, 237, 237, 0.72); }
  a.dl {
    display: block; margin-top: 22px; padding: 16px 20px; border-radius: 18px;
    background: linear-gradient(180deg, #FF5B5B, #E02B2B); color: #fff;
    font-size: 16.5px; font-weight: 900; text-decoration: none;
    box-shadow: 0 12px 30px rgba(224, 43, 43, 0.42);
  }
  .meta { margin-top: 9px; font-size: 12px; color: rgba(245, 237, 237, 0.45); }
  ol {
    margin: 20px 0 0; padding: 16px 34px 16px 18px; border-radius: 18px;
    background: rgba(255, 255, 255, 0.04); text-align: right;
    font-size: 13.5px; line-height: 2; color: rgba(245, 237, 237, 0.80);
  }
  ol li { list-style: decimal; }
  .foot { margin-top: 20px; font-size: 12px; color: rgba(245, 237, 237, 0.38); }
  .foot a { color: rgba(245, 237, 237, 0.5); text-decoration: none; border-bottom: 1px dotted rgba(245, 237, 237, 0.25); }
</style>
</head>
<body>
  <main class="card">
    <img class="logo" src="/icon-192.png" alt="EXAM COMMUNITY" />
    <h1>الموقع بقى تطبيق</h1>
    <p class="lead">كل حاجة بقت جوه تطبيق الامتحان على الأندرويد. نزّل التطبيق وافتح منه المذاكرة والامتحانات والإشعارات.</p>
    <a class="dl" href="${APK_URL}">تحميل التطبيق (APK)</a>
    <div class="meta">أندرويد ٦ وأحدث · آخر نسخة</div>
    <ol>
      <li>اضغط على زر التحميل ونزّل الملف.</li>
      <li>لو ظهرت رسالة، اسمح بتثبيت التطبيقات من خارج المتجر.</li>
      <li>افتح التطبيق وسجّل دخولك من جواه.</li>
    </ol>
    <div class="foot">لو انت المسؤول: <a href="/?admin=1">دخول لوحة الإدارة</a></div>
  </main>
  <script>
    // The admin/registrations link is a hash route (#registrations/<key>), so the fragment
    // never reaches the server and this page would swallow it. Send it through the admin
    // entry instead of dropping it; the site then opens that private view on this device.
    (function () {
      var h = location.hash || '';
      if (h.indexOf('#registrations/') === 0) {
        location.replace('/?admin=1' + h);
      }
    })();
  </script>
</body>
</html>`;
}

export default function middleware(request: Request) {
  const url = new URL(request.url);
  const path = url.pathname;

  // Only the app shell document is gated. Everything else (assets, images, /api/*) is untouched.
  if (path !== '/' && path !== '/index.html') {
    return next();
  }

  const key = process.env.APP_GATE_KEY || '';
  if (!key) {
    return next();
  }

  // The admin panel must stay reachable in a browser; the passcode login still guards it.
  if (url.searchParams.get('admin') === '1') {
    return next();
  }

  if (readCookie(request.headers.get('cookie')) === key) {
    return next();
  }

  const supplied = request.headers.get('x-app-key') || url.searchParams.get('k') || '';
  if (supplied && safeEqual(supplied, key)) {
    return new Response(null, {
      status: 302,
      headers: {
        location: '/',
        'set-cookie':
          COOKIE_NAME + '=' + encodeURIComponent(key) + '; Path=/; Max-Age=' + COOKIE_MAX_AGE + '; HttpOnly; Secure; SameSite=Lax',
        'cache-control': 'no-store',
      },
    });
  }

  const ua = request.headers.get('user-agent') || '';

  // Android phones and tablets in a browser get the download page, never the site.
  // The Android app itself sends the key header above, so it is already through.
  if (/Android/i.test(ua)) {
    return new Response(page(), {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store, must-revalidate',
        'x-robots-tag': 'noindex',
      },
    });
  }

  // iPhone, iPad and desktop get the site as normal.
  return next();
}
