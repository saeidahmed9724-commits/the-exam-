// One student's sign-in count, so the site can tell when the rating becomes mandatory.
// Only the number leaves this endpoint: no name, no committee, nothing else.
export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) {
    return res.status(503).json({ ok: false, error: 'signin_count_unavailable' });
  }

  const raw = req.method === 'GET' ? req.query?.student_id : req.body?.student_id;
  const id = typeof raw === 'string' ? raw.trim() : '';
  if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id)) {
    return res.status(400).json({ ok: false, error: 'bad_student_id' });
  }

  try {
    const response = await fetch(url + '/rest/v1/students?id=eq.' + id + '&select=visits', {
      headers: { apikey: key, Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('lookup_failed');
    const rows = await response.json();
    const visits = Array.isArray(rows) && rows.length ? Number(rows[0].visits) : 0;
    return res.status(200).json({ ok: true, visits: Number.isFinite(visits) ? visits : 0 });
  } catch (e) {
    console.warn('[signin-count] lookup failed', e);
    return res.status(503).json({ ok: false, error: 'signin_count_unavailable' });
  }
}
