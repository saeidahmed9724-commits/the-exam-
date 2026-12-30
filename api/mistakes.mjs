import { createHash } from 'node:crypto';

const MAX_EVENTS = 50000;
function getConfig() {
  return {
    url: (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, ''),
    service: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  };
}
function vaultId(profileKey, syncKey) {
  return createHash('sha256').update('mistake-vault-v1:' + profileKey + ':' + syncKey).digest('hex');
}
function validId(id) { return typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id); }
function validPayload(item) {
  return item && validId(item.eventId) &&
    typeof item.ciphertext === 'string' && item.ciphertext.length >= 24 && item.ciphertext.length <= 16000 &&
    typeof item.iv === 'string' && item.iv.length >= 16 && item.iv.length <= 40 &&
    /^[A-Za-z0-9_-]+$/.test(item.ciphertext) && /^[A-Za-z0-9_-]+$/.test(item.iv);
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  const { url, service } = getConfig();
  if (!url || !service) return res.status(503).json({ error: 'sync_not_configured' });
  const input = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return null; } })() : req.body;
  if (!input || typeof input.profileKey !== 'string' || !/^[\w-]{1,140}$/.test(input.profileKey) ||
      typeof input.syncKey !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(input.syncKey)) {
    return res.status(400).json({ error: 'invalid_sync_credentials' });
  }
  const id = vaultId(input.profileKey, input.syncKey);
  const headers = { apikey: service, Authorization: 'Bearer ' + service };
  try {
    if (input.action === 'list') {
      const offset = input.offset === undefined ? 0 : Number(input.offset);
      if (!Number.isInteger(offset) || offset < 0 || offset > MAX_EVENTS) {
        return res.status(400).json({ error: 'invalid_offset' });
      }
      const pageSize = 200;
      const endpoint = url + '/rest/v1/student_mistake_events?select=event_id,ciphertext,iv' +
        '&vault_id=eq.' + id + '&order=created_at.asc,event_id.asc' +
        '&offset=' + offset + '&limit=' + (pageSize + 1);
      const r = await fetch(endpoint, { headers, signal: AbortSignal.timeout(12000) });
      if (!r.ok) return res.status(503).json({ error: r.status === 404 ? 'schema_not_installed' : 'storage_unavailable' });
      const rows = await r.json();
      if (!Array.isArray(rows)) return res.status(503).json({ error: 'storage_unavailable' });
      const hasMore = rows.length > pageSize;
      if (hasMore && offset + pageSize >= MAX_EVENTS) {
        return res.status(409).json({ error: 'vault_event_limit_reached' });
      }
      return res.status(200).json({
        events: rows.slice(0, pageSize).map(row => ({ eventId: row.event_id, ciphertext: row.ciphertext, iv: row.iv })),
        nextOffset: hasMore ? offset + pageSize : null
      });
    }
    if (input.action === 'append') {
      if (!Array.isArray(input.events) || input.events.length < 1 || input.events.length > 20 ||
          !input.events.every(validPayload)) return res.status(400).json({ error: 'invalid_events' });
      const body = input.events.map(e => ({
        vault_id: id, event_id: e.eventId, ciphertext: e.ciphertext, iv: e.iv,
      }));
      const r = await fetch(url + '/rest/v1/student_mistake_events?on_conflict=vault_id,event_id', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) return res.status(503).json({ error: r.status === 404 ? 'schema_not_installed' : 'storage_unavailable' });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'invalid_action' });
  } catch { return res.status(503).json({ error: 'storage_unavailable' }); }
}
