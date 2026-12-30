// Only anonymous aggregate counts leave this endpoint. No student rows, names or IDs.
export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) return res.status(503).json({ error: 'stats_unavailable' });

  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
  const parts = fmt.formatToParts(new Date());
  const part = (type: string) => parts.find(p => p.type === type)?.value || '';
  const day = part('year') + '-' + part('month') + '-' + part('day');
  const offsetAt = (time: number) => {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', timeZoneName: 'shortOffset' }).formatToParts(new Date(time)).find(p => p.type === 'timeZoneName')?.value || 'GMT+2';
    return Number(name.match(/GMT([+-][0-9]+)/)?.[1] || 2);
  };
  const midnight = Date.UTC(Number(part('year')), Number(part('month')) - 1, Number(part('day')));
  const start = new Date(midnight - offsetAt(midnight + 43200000) * 3600000).toISOString();
  const nextUtcMidnight = midnight + 86400000;
  const end = new Date(nextUtcMidnight - offsetAt(nextUtcMidnight + 43200000) * 3600000).toISOString();

  const fetchRows = async (limit: number, todayOnly: boolean): Promise<any[]> => {
    const params = new URLSearchParams({
      select: 'student_id,grade,subject,mode,total_score,max_score,created_at',
      order: 'created_at.desc',
      limit: String(limit),
    });
    if (todayOnly) {
      params.append('created_at', 'gte.' + start);
      params.append('created_at', 'lt.' + end);
    }
    const response = await fetch(url + '/rest/v1/exam_results?' + params.toString(), {
      headers: { apikey: key, Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error('stats_fetch_failed');
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  };

  try {
    // Today's unique students, plus all-time latest attempts for grade/subject/mode charts.
    const [todayRows, historyRows] = await Promise.all([fetchRows(2000, true), fetchRows(5000, false)]);
    const studentsToday = new Set(todayRows.map(r => r.student_id).filter(Boolean)).size;
    const latestPerStudent = new Map<string, { group: string; percentage: number }>();
    for (const row of historyRows) {
      if (!row.student_id || !row.grade || !row.subject) continue;
      const max = Number(row.max_score), score = Number(row.total_score);
      if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(score)) continue;
      const group = String(row.grade) + ':' + String(row.subject) + ':' + String(row.mode || 'FULL');
      const id = group + ':' + String(row.student_id);
      if (latestPerStudent.has(id)) continue;
      latestPerStudent.set(id, { group, percentage: Math.min(100, Math.max(0, score / max * 100)) });
    }
    const buckets: Record<string, { total: number; bins: number[] }> = {};
    for (const row of latestPerStudent.values()) {
      const bucket = buckets[row.group] || (buckets[row.group] = { total: 0, bins: [0, 0, 0, 0, 0] });
      bucket.total++;
      bucket.bins[Math.min(4, Math.floor(row.percentage / 20))]++;
    }
    // Hide cohorts with fewer than five distinct students.
    const distribution = Object.fromEntries(Object.entries(buckets).filter(([, b]) => b.total >= 5));
    return res.status(200).json({
      day, studentsToday, distribution,
      todayTruncated: todayRows.length === 2000,
      historyTruncated: historyRows.length === 5000,
    });
  } catch {
    return res.status(503).json({ error: 'stats_unavailable' });
  }
}
