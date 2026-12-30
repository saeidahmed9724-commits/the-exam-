// Drops calendar events whose time has passed from app_state.calendar_events_v1.
// Runs with the service role because students cannot write app_state.
// Kept as plain JS (.mjs) so it never depends on the TypeScript build.
const DEFAULT_EVENT_DURATION_MINUTES = 120;

function isPassed(event, now) {
  const start = new Date(`${event.date}T${(event.time || '00:00').slice(0, 5)}:00`).getTime();
  if (!Number.isFinite(start)) return false;
  const end = event.endTime
    ? new Date(`${event.date}T${event.endTime.slice(0, 5)}:00`).getTime()
    : start + DEFAULT_EVENT_DURATION_MINUTES * 60000;
  return Number.isFinite(end) ? end < now : false;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) return res.status(503).json({ error: 'unavailable' });

  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  try {
    const read = await fetch(
      url + '/rest/v1/app_state?select=value&key=eq.calendar_events_v1&limit=1',
      { headers, signal: AbortSignal.timeout(10000) }
    );
    if (!read.ok) throw new Error('read_failed');
    const rows = await read.json();
    const stored = Array.isArray(rows) && rows[0] ? rows[0].value : null;
    const events = Array.isArray(stored) ? stored : Array.isArray(stored && stored.events) ? stored.events : [];
    if (!events.length) return res.status(200).json({ removed: 0, remaining: 0 });

    const now = Date.now();
    const kept = events.filter((event) => !isPassed(event, now));
    const removed = events.length - kept.length;
    if (removed > 0) {
      const write = await fetch(url + '/rest/v1/app_state?key=eq.calendar_events_v1', {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({ value: kept }),
        signal: AbortSignal.timeout(10000),
      });
      if (!write.ok) throw new Error('write_failed');
    }
    return res.status(200).json({ removed, remaining: kept.length });
  } catch {
    return res.status(503).json({ error: 'cleanup_failed' });
  }
}
