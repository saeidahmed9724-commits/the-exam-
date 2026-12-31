import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { restRequest, safeEqualStrings } from './_lib/adminAuth.js';

const KEY_PREFIX = 'webpush:identity_change:';
const MAX_ROWS = 1000;
const WRITE_LIMIT = 30;
const WRITE_WINDOW_MS = 60_000;
const writes = new Map<string, { count: number; resetAt: number }>();

const IdentityFields = z.object({
  oldName: z.string().trim().min(1).max(120),
  oldCommittee: z.string().trim().min(1).max(40),
  newName: z.string().trim().min(1).max(120),
  newCommittee: z.string().trim().min(1).max(40),
});
const RequestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('record'), ...IdentityFields.shape }),
  z.object({ action: z.literal('list'), accessKey: z.string().min(8).max(200) }),
  z.object({ action: z.literal('history'), accessKey: z.string().min(8).max(200), name: z.string().min(1).max(120), committee: z.string().min(1).max(40) }),
  z.object({ action: z.literal('delete-for-identity'), accessKey: z.string().min(8).max(200), name: z.string().min(1).max(120), committee: z.string().min(1).max(40) }),
]);

type StoredChange = {
  id: string;
  oldStudentId: string;
  newStudentId: string;
  oldName: string;
  oldCommittee: string;
  newName: string;
  newCommittee: string;
  createdAt: string;
};

type StateRow = { key?: string; value?: StoredChange };

function clean(value: string, max: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
function isTestName(raw: string): boolean {
  const name = raw
    .toLowerCase()
    .replace(AR_DIACRITICS, '')
    .replace(/\u0640/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ؤئ]/g, 'ء')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s\-_.]+/g, ' ');
  return [
    'تجربه', 'اختبار', 'تست', 'تيست', 'تجريبي', 'فحص', 'ديمو',
    'test', 'testing', 'tester', 'trial', 'demo', 'dummy', 'fake',
  ].some((word) => name === word || name.startsWith(word));
}

function clientIp(req: any): string {
  const value = req.headers?.['x-forwarded-for'];
  const first = Array.isArray(value) ? value[0] : String(value || '');
  return first.split(',')[0].trim() || 'unknown';
}

function overWriteLimit(ip: string): boolean {
  const now = Date.now();
  const current = writes.get(ip);
  if (!current || now >= current.resetAt) {
    writes.set(ip, { count: 1, resetAt: now + WRITE_WINDOW_MS });
    if (writes.size > 5000) writes.clear();
    return false;
  }
  current.count += 1;
  return current.count > WRITE_LIMIT;
}

async function registrationsKeyOk(candidate: string): Promise<boolean> {
  const query = new URLSearchParams({ select: 'value', key: 'eq.registrations_key', limit: '1' });
  const response = await restRequest(`private_config?${query.toString()}`, { method: 'GET' });
  if (!response.ok) return false;
  const rows = (await response.json().catch(() => [])) as Array<{ value?: string }>;
  const stored = Array.isArray(rows) && rows.length ? String(rows[0]?.value || '') : '';
  return Boolean(stored) && safeEqualStrings(stored, candidate);
}

async function getStudent(name: string, committee: string): Promise<{ id: string } | null> {
  const query = new URLSearchParams({
    select: 'id',
    name: `eq.${clean(name, 120)}`,
    committee: `eq.${clean(committee, 40)}`,
    limit: '1',
  });
  const response = await restRequest(`students?${query.toString()}`, { method: 'GET' });
  if (!response.ok) throw new Error('student_lookup_failed');
  const rows = (await response.json().catch(() => [])) as Array<{ id?: string }>;
  const id = Array.isArray(rows) && rows.length ? String(rows[0]?.id || '') : '';
  return id ? { id } : null;
}

function validStoredChange(value: unknown): value is StoredChange {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<StoredChange>;
  return (
    typeof item.id === 'string' &&
    typeof item.oldStudentId === 'string' &&
    typeof item.newStudentId === 'string' &&
    typeof item.oldName === 'string' &&
    typeof item.oldCommittee === 'string' &&
    typeof item.newName === 'string' &&
    typeof item.newCommittee === 'string' &&
    typeof item.createdAt === 'string'
  );
}

async function readRows(): Promise<StateRow[]> {
  const query = new URLSearchParams({
    select: 'key,value',
    key: `like.${KEY_PREFIX}*`,
    limit: String(MAX_ROWS),
    order: 'updated_at.desc',
  });
  const response = await restRequest(`app_state?${query.toString()}`, { method: 'GET' });
  if (!response.ok) throw new Error('history_read_failed');
  const rows = (await response.json().catch(() => [])) as StateRow[];
  return Array.isArray(rows)
    ? rows.filter((row) => row?.key?.startsWith(KEY_PREFIX) && validStoredChange(row.value))
    : [];
}

function linkedRows(rows: StateRow[], startIds: Set<string>): StateRow[] {
  const linked = new Set<string>();
  const ids = new Set(startIds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const row of rows) {
      const value = row.value;
      if (!value || !row.key || linked.has(row.key)) continue;
      if (!ids.has(value.oldStudentId) && !ids.has(value.newStudentId)) continue;
      linked.add(row.key);
      if (value.oldStudentId) ids.add(value.oldStudentId);
      if (value.newStudentId) ids.add(value.newStudentId);
      changed = true;
    }
  }
  return rows.filter((row) => row.key && linked.has(row.key));
}

function publicRows(rows: StateRow[]) {
  return rows
    .map((row) => row.value)
    .filter((value): value is StoredChange => validStoredChange(value))
    .map((value) => ({
      id: value.id,
      old_name: value.oldName,
      old_committee: value.oldCommittee,
      new_name: value.newName,
      new_committee: value.newCommittee,
      created_at: value.createdAt,
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

async function recordChange(
  body: { action: 'record'; oldName: string; oldCommittee: string; newName: string; newCommittee: string },
  req: any,
  res: any
) {
  const oldName = clean(body.oldName, 120);
  const oldCommittee = clean(body.oldCommittee, 40);
  const newName = clean(body.newName, 120);
  const newCommittee = clean(body.newCommittee, 40);
  if (
    overWriteLimit(clientIp(req)) ||
    isTestName(oldName) ||
    isTestName(newName) ||
    !oldName || !oldCommittee || !newName || !newCommittee ||
    /[0-9]/.test(newName) || !/^\d+$/.test(newCommittee) ||
    (oldName.toLowerCase() === newName.toLowerCase() && oldCommittee === newCommittee)
  ) {
    return res.status(200).json({ ok: true, recorded: false });
  }

  const [oldStudent, newStudent] = await Promise.all([
    getStudent(oldName, oldCommittee),
    getStudent(newName, newCommittee),
  ]);
  if (!oldStudent || !newStudent) return res.status(200).json({ ok: true, recorded: false });

  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const value: StoredChange = {
    id,
    oldStudentId: oldStudent.id,
    newStudentId: newStudent.id,
    oldName,
    oldCommittee,
    newName,
    newCommittee,
    createdAt,
  };
  const saved = await restRequest('app_state?on_conflict=key', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: { key: `${KEY_PREFIX}${id}`, value, updated_at: createdAt },
  });
  if (!saved.ok) throw new Error('history_write_failed');
  return res.status(200).json({ ok: true, recorded: true });
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  let raw = req.body;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = null; }
  }
  const parsed = RequestSchema.safeParse(raw);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'طلب غير صالح' });

  try {
    const body = parsed.data;
    if (body.action === 'record') return await recordChange(body, req, res);
    if (!(await registrationsKeyOk(body.accessKey))) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return res.status(401).json({ ok: false, error: 'الرابط مش صح' });
    }

    const rows = await readRows();
    if (body.action === 'list') return res.status(200).json({ ok: true, changes: publicRows(rows) });

    if (body.action === 'history') {
      const student = await getStudent(body.name, body.committee);
      if (!student) return res.status(200).json({ ok: true, changes: [] });
      return res.status(200).json({ ok: true, changes: publicRows(linkedRows(rows, new Set([student.id]))) });
    }

    const matching = rows.filter((row) => {
      const value = row.value;
      return value && (
        (value.oldName.toLowerCase() === body.name.trim().toLowerCase() && value.oldCommittee === body.committee.trim()) ||
        (value.newName.toLowerCase() === body.name.trim().toLowerCase() && value.newCommittee === body.committee.trim())
      );
    });
    const seedIds = new Set<string>();
    matching.forEach((row) => {
      if (row.value?.oldStudentId) seedIds.add(row.value.oldStudentId);
      if (row.value?.newStudentId) seedIds.add(row.value.newStudentId);
    });
    const deleting = linkedRows(rows, seedIds);
    let deleted = 0;
    for (const row of deleting) {
      if (!row.key) continue;
      const query = new URLSearchParams({ key: `eq.${row.key}` });
      const response = await restRequest(`app_state?${query.toString()}`, { method: 'DELETE' });
      if (response.ok) deleted += 1;
      else throw new Error('history_delete_failed');
    }
    return res.status(200).json({ ok: true, deleted });
  } catch (error) {
    console.error('[identity-history] request failed', error);
    return res.status(502).json({ ok: false, error: 'تعذر حفظ أو تحميل سجل تعديلات البيانات' });
  }
}
