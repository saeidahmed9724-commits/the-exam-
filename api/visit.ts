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

  return res.status(200).json({
    ok: true,
    ip,
    country,
    region,
    city,
    timezone,
    receivedAt: new Date().toISOString(),
  });
}
