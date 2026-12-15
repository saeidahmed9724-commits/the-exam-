import { getSavedAdminToken } from './adminAuthService';

// Sends a real FCM push (topic "all" = every installed EXAM COMMUNITY app) through
// the serverless endpoint /api/push. The admin session token authorises it, so an
// admin who is logged in never has to paste a secret or open the Firebase console.

export type PushResult = { ok: boolean; accepted?: boolean; error?: string };

export async function sendPush(params: {
  id?: string;
  title: string;
  body: string;
  link?: string;
}): Promise<PushResult> {
  const token = getSavedAdminToken();
  if (!token) return { ok: false, error: 'جلسة الإدارة غير متاحة' };
  try {
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        id: params.id,
        title: params.title,
        body: params.body,
        link: params.link || '',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.accepted) return { ok: true, accepted: true };
    return { ok: false, error: data?.error ? String(data.error) : `HTTP ${res.status}` };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالسيرفر' };
  }
}

export type ContentKind = 'calendar' | 'resource' | 'quiz';

const CONTENT_HEADLINE: Record<ContentKind, string> = {
  calendar: '📅 موعد جديد على المنصة',
  resource: '📚 محتوى جديد',
  quiz: '🧠 كويز جديد',
};

// Fire-and-forget announcement for freshly published content.
export function announceNewContent(kind: ContentKind, params: { title: string; detail?: string }): void {
  const headline = CONTENT_HEADLINE[kind] || '🔔 جديد على المنصة';
  const line = [params.title.trim(), (params.detail || '').trim()].filter(Boolean).join(' — ');
  void sendPush({
    id: `content_${kind}_${Date.now()}`,
    title: headline,
    body: line || headline,
  });
}
