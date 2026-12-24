import { next } from '@vercel/functions';

export const config = {
  runtime: 'nodejs',
};

const APK_URL =
  'https://github.com/saeidahmed9724-commits/the-exam-/releases/latest/download/EXAM-COMMUNITY-latest.apk';

function page(): string {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#0D0102" />
<meta name="robots" content="noindex" />
<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
<title>EXAM COMMUNITY — تحميل التطبيق</title>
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
  .site {
    display: block; margin-top: 18px; font-size: 13.5px; font-weight: 900;
    color: rgba(245, 237, 237, 0.78); text-decoration: none;
    border: 1px solid rgba(255, 75, 75, 0.32); border-radius: 16px; padding: 13px 18px;
  }
</style>
</head>
<body>
  <main class="card">
    <img class="logo" src="/icon-192.png" alt="EXAM COMMUNITY" />
    <h1>تطبيق الامتحان للأندرويد</h1>
    <p class="lead">التطبيق اختياري. تقدر تفتح الموقع عادي من المتصفح على أي جهاز، أو تنزّل التطبيق لو حابب.</p>
    <a class="dl" href="${APK_URL}">تحميل التطبيق (APK)</a>
    <div class="meta">أندرويد ٦ وأحدث · آخر نسخة</div>
    <a class="site" href="/">افتح الموقع من المتصفح ←</a>
    <ol>
      <li>اضغط على زر التحميل ونزّل الملف.</li>
      <li>لو ظهرت رسالة، اسمح بتثبيت التطبيقات من خارج المتجر.</li>
      <li>افتح التطبيق وسجّل دخولك من جواه.</li>
    </ol>
    <div class="foot">لو انت المسؤول: <a href="/?admin=1">دخول لوحة الإدارة</a></div>
  </main>
  <script>
    // The admin/registrations link is a hash route (#registrations/<key>), so the fragment
    // never reaches the server. Send it through the admin entry instead of dropping it;
    // the site then opens that private view on this device.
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

  // Access model (Dec 24, 2026): the site opens as a normal website on every device,
  // Android included. The Android app is optional, so this route only serves the
  // download page that the site links to; nothing is gated by user-agent or app key.
  if (url.pathname !== '/app' && url.pathname !== '/app/') {
    return next();
  }

  return new Response(page(), {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store, must-revalidate',
      'x-robots-tag': 'noindex',
    },
  });
}
