const TOKEN_STORAGE_KEY = 'exam_admin_session_token_v1';

export function getSavedAdminToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearSavedAdminToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export async function loginAdminServer(
  passcode: string
): Promise<{ ok: boolean; token?: string; error?: string }> {
  try {
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login', passcode: passcode.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok && data?.token) {
      try {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      } catch {
        /* ignore */
      }
      return { ok: true, token: data.token };
    }
    return {
      ok: false,
      error: data?.error || 'كلمة المرور خاطئة',
    };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالسيرفر للتحقق' };
  }
}

export async function dispatchAdminPushServer(params: {
  title: string;
  body: string;
  link?: string;
}): Promise<boolean> {
  const token = getSavedAdminToken();
  if (!token) return false;
  try {
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'send_push',
        token,
        title: params.title,
        body: params.body,
        link: params.link || '',
      }),
    });
    const data = await res.json().catch(() => ({}));
    return Boolean(res.ok && data?.oneSignalSent);
  } catch {
    return false;
  }
}
