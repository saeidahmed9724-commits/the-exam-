# باتش الأمان — الامتحان

انسخ الملفات دي فوق نفس المسارات في المشروع (بتستبدل الموجود)، وامسح الملف ده:

    .github/App.tsx        (نسخة قديمة فيها باسورد 9933 في الكلاينت)

## ترتيب التنفيذ (مهم)

1) **متغيرات Vercel** (Settings → Environment Variables) ثم Redeploy:

| المتغير | القيمة |
|---|---|
| ADMIN_PASSCODE | 8 حروف/أرقام على الأقل، وغير 9933 |
| ADMIN_SESSION_SECRET | نص عشوائي 32+ حرف، مختلف عن الباسورد (مثلاً: `openssl rand -hex 32`) |
| SUPABASE_SERVICE_ROLE_KEY | من Supabase → Project Settings → API → service_role (سري، ماتحطوش في VITE_) |
| SUPABASE_URL | نفس قيمة VITE_SUPABASE_URL (اختياري لو VITE_SUPABASE_URL موجود) |

   بدون ADMIN_PASSCODE/ADMIN_SESSION_SECRET الصح، تسجيل دخول الأدمن بيرفض عمداً (503).

2) انشر الكود الجديد (push → Vercel). اتأكد إنك تقدر تسجل دخول أدمن وتحفظ إعداد.

3) **بعدين** شغّل `supabase/001_lockdown_app_state.sql` في Supabase → SQL Editor.
   لو شغلته قبل الخطوة 2 الأدمن بانل مش هيقدر يحفظ.

4) اختبار سريع بعد التنفيذ:
   - طالب عادي: الموقع يفتح، البروفايل والتحديات شغالة.
   - أدمن: تعديل إعدادات/أسئلة/إشعار يتحفظ ويظهر بعد refresh.
   - من الـ console بالمفتاح العام: `upsert` على `site_settings` لازم يفشل.

## اللي اتغير
- `api/_lib/adminAuth.ts` (جديد): بدون أي قيم افتراضية، rate-limit دائم (لكل IP + إجمالي).
- `api/admin.ts`: يستخدم اللي فوق. نفس شكل الـ API القديم.
- `api/state.ts` (جديد): كتابة/حذف مفاتيح app_state للأدمن فقط بالـ service role.
- `api/push.mjs`, `api/push-subscribe.ts`: نفس منطق السر، واشتراكات الإشعارات بقت للسيرفر بس.
- `services/supabaseService.ts`: بيفحص الأخطاء (ما بقاش فيه فشل صامت)، ويوجّه كتابات الأدمن لـ /api/state،
  ونتايج الامتحانات اللي فشل رفعها بتتخزن على الجهاز وتتبعت تاني.
- `services/profileService.ts`: حذف البروفايل بقى عبر السيرفر.
- `vite.config.ts`: شيلت 9933 من وضع التطوير.

## ملاحظات
- كتابات الطلاب المسموحة: `student_profile::*`, `visitor_telemetry_log_v1`, `challenge_room::*`, `challenge_invite::*`, `challenge_leaderboard_v1`. (سيبتها زي ما هي حسب طلبك.)
- تأثير جانبي إيجابي: كان كل متصفح بيكتب `examConfig` تلقائياً؛ دلوقتي بيتجاهل الكتابة لو مش جلسة أدمن.
- تأثير جانبي: بذرة التقويم (`calendar_seed_*`) هتتكتب أول مرة يفتح فيها أدمن بس.
- القيم الأكبر من ~4MB (ملفات بصيغة dataURL في `study_blob::`) هترفضها Vercel؛ استخدم Supabase Storage للملفات الكبيرة.
- الباسورد القديم 9933 لازم يتغير؛ لو كان معروف لحد، ودّي الـ ADMIN_SESSION_SECRET الجديد بيلغي كل الجلسات القديمة.
