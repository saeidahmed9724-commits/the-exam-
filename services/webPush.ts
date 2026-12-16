// Web push for the installed web app (iOS 16.4+ Safari, and any browser with Push).
// The Android APK keeps using FCM; this is the path for a phone that installed the site
// to its home screen instead.

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    typeof Notification !== 'undefined'
  );
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const ios = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return ios || window.matchMedia('(display-mode: standalone)').matches;
}

export async function enableWebPush(): Promise<{ ok: boolean; reason?: string }> {
  if (!pushSupported()) return { ok: false, reason: 'unsupported' };
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return { ok: false, reason: 'denied' };

    const registration = await navigator.serviceWorker.ready;
    const keyRes = await fetch('/api/push-subscribe', { method: 'GET' });
    const keyData = await keyRes.json().catch(() => ({}));
    const publicKey = String(keyData?.key || '');
    if (!publicKey) return { ok: false, reason: 'not_configured' };

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const res = await fetch('/api/push-subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: subscription.toJSON() }),
    });
    if (!res.ok) return { ok: false, reason: 'store_failed' };
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: String((e as Error)?.message || e).slice(0, 120) };
  }
}

// iOS only lets a page ask for notification permission after a tap, so the app shows
// one small button instead of asking on load.
export function offerWebPushIfNeeded(): void {
  if (!pushSupported() || !isStandalone()) return;
  if (Notification.permission === 'granted') {
    void enableWebPush();
    return;
  }
  if (Notification.permission === 'denied') return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = '🔔 تفعيل الإشعارات';
  btn.setAttribute('aria-label', 'تفعيل الإشعارات');
  btn.style.cssText = [
    'position:fixed',
    'z-index:2147483000',
    'inset-inline-start:50%',
    'transform:translateX(-50%)',
    'bottom:calc(18px + env(safe-area-inset-bottom))',
    'padding:12px 20px',
    'border-radius:999px',
    'border:1px solid rgba(255,75,75,0.55)',
    'background:rgba(26,4,6,0.94)',
    'color:#fff',
    'font:800 14px/1 Cairo, system-ui, sans-serif',
    'box-shadow:0 12px 30px rgba(0,0,0,0.55)',
    'cursor:pointer',
  ].join(';');

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = '...جاري التفعيل';
    const result = await enableWebPush();
    if (result.ok) {
      btn.textContent = '✅ الإشعارات شغالة';
      setTimeout(() => btn.remove(), 2500);
    } else {
      btn.textContent = result.reason === 'denied' ? 'الإشعارات مقفولة من إعدادات الموبايل' : 'تعذر التفعيل، جرّب تاني';
      btn.disabled = false;
    }
  });

  document.body.appendChild(btn);
}
