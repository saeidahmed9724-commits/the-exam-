function safeDecodeHeader(val: unknown): string | undefined {
  if (typeof val !== 'string' || !val.trim()) return undefined;
  try {
    return decodeURIComponent(val.trim()).slice(0, 100);
  } catch {
    return val.trim().slice(0, 100);
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const rawFwd = req.headers?.['x-forwarded-for'];
  const fwdIp =
    typeof rawFwd === 'string'
      ? rawFwd.split(',')[0]?.trim()
      : Array.isArray(rawFwd)
        ? String(rawFwd[0] || '').split(',')[0]?.trim()
        : '';

  const realIp = typeof req.headers?.['x-real-ip'] === 'string' ? req.headers['x-real-ip'].trim() : '';
  const sockIp = typeof req.socket?.remoteAddress === 'string' ? req.socket.remoteAddress.trim() : '';

  const ip = (fwdIp || realIp || sockIp || 'غير معروف').slice(0, 80);
  const country = safeDecodeHeader(req.headers?.['x-vercel-ip-country']);
  const region = safeDecodeHeader(req.headers?.['x-vercel-ip-country-region']);
  const city = safeDecodeHeader(req.headers?.['x-vercel-ip-city']);
  const timezone = safeDecodeHeader(req.headers?.['x-vercel-ip-timezone']);

  // Optional: one student's sign-in count, so the site knows when the rating is
  // mandatory. Only the number is returned, never a name or a committee.
  const studentId = typeof req.query?.student_id === 'string' ? req.query.student_id.trim() : '';
  let visits: number | null = null;
  if (studentId && /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(studentId)) {
    const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    if (url && key) {
      try {
        const response = await fetch(url + '/rest/v1/students?id=eq.' + studentId + '&select=visits', {
          headers: { apikey: key, Authorization: 'Bearer ' + key },
          signal: AbortSignal.timeout(8000),
        });
        if (response.ok) {
          const rows = await response.json();
          const count = Array.isArray(rows) && rows.length ? Number(rows[0].visits) : 0;
          visits = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
        }
      } catch (e) {
        console.warn('[visit] signin count lookup failed', e);
      }
    }
  }

  return res.status(200).json({
    ok: true,
    ip,
    country,
    region,
    city,
    timezone,
    receivedAt: new Date().toISOString(),
    visits,
  });
}
