// Privacy-preserving public aggregate; never expose exam_results rows or student IDs.
export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) return res.status(503).json({ error: 'stats_unavailable' });
  const cairo = new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'});
  const parts = cairo.formatToParts(new Date());
  const value=(type:string)=>parts.find(p=>p.type===type)?.value||'';
  const date = value('year')+'-'+value('month')+'-'+value('day');
  // Calculate both Cairo day boundaries independently so DST transition days work.
  const offsetAt=(ms:number)=>{
    const tz = new Intl.DateTimeFormat('en-US',{timeZone:'Africa/Cairo',timeZoneName:'shortOffset'}).formatToParts(new Date(ms)).find(p=>p.type==='timeZoneName')?.value||'GMT+2';
    return Number(tz.match(/GMT([+-][0-9]+)/)?.[1]||2);
  };
  const midnight = Date.UTC(Number(value('year')),Number(value('month'))-1,Number(value('day')));
  const nextMidnight = midnight+86400000;
  const start = new Date(midnight-offsetAt(midnight+43200000)*3600000).toISOString();
  const end = new Date(nextMidnight-offsetAt(nextMidnight+43200000)*3600000).toISOString();
  try {
    const params = new URLSearchParams({ select:'student_id,grade,subject,mode,total_score,max_score,created_at', created_at:`gte.${start}`, order:'created_at.desc', limit:'1000' });
    // PostgREST requires repeated created_at filters for a bounded day range.
    const endpoint = url+'/rest/v1/exam_results?'+params+'&created_at=lt.'+encodeURIComponent(end);
    const r = await fetch(endpoint,{headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)});
    if(!r.ok) return res.status(503).json({error:'stats_unavailable'});
    const rows:any[] = await r.json();
    const unique = new Set(rows.map(x=>x.student_id).filter(Boolean));
    const buckets:Record<string,{total:number;bins:number[]}> = {};
    const seen = new Set<string>();
    // Rows are ordered newest first: count each student only once per grade/subject.
    for(const row of rows){
      if(!row.student_id || !row.grade || !row.subject || !Number.isFinite(Number(row.max_score)) || Number(row.max_score)<=0)continue;
      const group = String(row.grade)+':'+String(row.subject)+':'+String(row.mode||'FULL');
      const membership = group+':'+String(row.student_id);
      if(seen.has(membership))continue;
      seen.add(membership);
      const bucket=buckets[group] || (buckets[group]={total:0,bins:[0,0,0,0,0]});
      const pct=Math.max(0,Math.min(100,Number(row.total_score)/Number(row.max_score)*100));
      bucket.bins[Math.min(4,Math.floor(pct/20))]++;bucket.total++;
    }
    // Suppress small groups to avoid reidentification.
    const distribution = Object.fromEntries(Object.entries(buckets).filter(([,v])=>v.total>=5));
    return res.status(200).json({day:date,studentsToday:unique.size,distribution,truncated:rows.length===1000});
  }catch{return res.status(503).json({error:'stats_unavailable'});}
}
