import { ExamAttemptRecord, Question, ExamResult } from '../types';

/**
 * Mistake activity is an append-only log so simultaneous/offline edits on
 * multiple devices do not overwrite one another. Each operation has a UUID.
 * Cloud records are AES-GCM encrypted on the device before upload.
 *
 * Sync is opt-in via a random 256-bit recovery code (NOT name/committee).
 */
export interface MistakeEntry {
  id: string;
  question: Question;
  grade: string;
  subject: string;
  wrongCount: number;
  lastWrongAt: string;
  lastAnswer: string;
}
interface MistakeOp {
  eventId: string;
  at: string;
  type: 'wrong' | 'remove';
  mistakeId: string;
  count?: number;
  question?: Question;
  grade?: string;
  subject?: string;
  answer?: string;
}
interface EncryptedEvent { eventId: string; ciphertext: string; iv: string }
const legacyKey = (key: string) => 'exam_mistakes_v1::' + encodeURIComponent(key);
const opsKey = (key: string) => 'exam_mistake_events_v2::' + encodeURIComponent(key);
const migratedKey = (key: string) => 'exam_mistake_migrated_v2::' + encodeURIComponent(key);
const secretKey = (key: string) => 'exam_mistake_sync_key_v1::' + encodeURIComponent(key);

function emit(profileKey: string) {
  window.dispatchEvent(new CustomEvent('exam-mistakes-updated', { detail: profileKey }));
}
function uuid(): string { return crypto.randomUUID(); }
function encode(data: Uint8Array): string {
  let binary = '';
  data.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(data: string): Uint8Array {
  const binary = atob(data.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4-data.length%4)%4));
  return Uint8Array.from(binary, c=>c.charCodeAt(0));
}
function keyCodeIsValid(code: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(code) && decode(code).length === 32;
}
function readLegacy(profileKey: string): MistakeEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(legacyKey(profileKey)) || '[]');
    return Array.isArray(parsed) ? parsed.filter(x => x?.id && x?.question?.id) : [];
  } catch { return []; }
}
function saveOps(profileKey: string, ops: MistakeOp[]): void {
  localStorage.setItem(opsKey(profileKey), JSON.stringify(ops));
  emit(profileKey);
}
function readOps(profileKey: string): MistakeOp[] {
  try {
    let ops: MistakeOp[] = JSON.parse(localStorage.getItem(opsKey(profileKey)) || '[]');
    if (!Array.isArray(ops)) ops = [];
    if (localStorage.getItem(migratedKey(profileKey)) !== '1') {
      const old = readLegacy(profileKey);
      if (old.length) {
        const migrated = old.map((row): MistakeOp => ({
          eventId: uuid(), type: 'wrong', mistakeId: row.id, at: row.lastWrongAt || new Date().toISOString(),
          count: Math.max(1, Number(row.wrongCount) || 1),
          question: row.question, grade: row.grade, subject: row.subject, answer: row.lastAnswer,
        }));
        ops = mergeOps(ops, migrated);
        saveOps(profileKey, ops);
      }
      localStorage.setItem(migratedKey(profileKey), '1');
    }
    return ops;
  } catch { return []; }
}
function mergeOps(...groups: MistakeOp[][]): MistakeOp[] {
  const result = new Map<string, MistakeOp>();
  for (const group of groups) for (const op of group) {
    if (op && typeof op.eventId === 'string' && typeof op.at === 'string' &&
      (op.type === 'wrong' || op.type === 'remove') && typeof op.mistakeId === 'string') {
      result.set(op.eventId, op);
    }
  }
  return [...result.values()].sort((a,b) => a.at.localeCompare(b.at) || a.eventId.localeCompare(b.eventId));
}
function materialize(ops: MistakeOp[]): MistakeEntry[] {
  const rows = new Map<string, MistakeEntry>();
  for (const op of mergeOps(ops)) {
    if (op.type === 'remove') { rows.delete(op.mistakeId); continue; }
    if (!op.question?.id) continue;
    const old = rows.get(op.mistakeId);
    rows.set(op.mistakeId, {
      id: op.mistakeId, question: op.question,
      grade: op.grade || old?.grade || '2',
      subject: op.subject || old?.subject || '',
      wrongCount: (old?.wrongCount || 0) + Math.max(1, op.count || 1),
      lastWrongAt: op.at, lastAnswer: op.answer || '',
    });
  }
  return [...rows.values()].sort((a,b) => b.lastWrongAt.localeCompare(a.lastWrongAt)).slice(0,350);
}
export function getMistakes(profileKey: string): MistakeEntry[] {
  return profileKey ? materialize(readOps(profileKey)) : [];
}
export function recordMistakes(profileKey: string, result: ExamResult, grade: string, subject: string): void {
  if (!profileKey) return;
  const added: MistakeOp[] = [];
  for (const item of result.details.wrongQuestions || []) {
    if (!item.question?.id) continue;
    added.push({
      eventId: uuid(), at: new Date().toISOString(), type: 'wrong',
      mistakeId: grade + ':' + (subject || '') + ':' + item.question.id,
      count: 1, grade, subject, question: item.question, answer: item.userAnswer || '',
    });
  }
  if (!added.length) return;
  try { saveOps(profileKey, mergeOps(readOps(profileKey), added)); } catch { /* storage full */ }
  void syncMistakes(profileKey).catch(() => {});
}
export function removeMistake(profileKey: string, id: string): void {
  if (!profileKey || !id) return;
  try {
    saveOps(profileKey, mergeOps(readOps(profileKey), [{ eventId: uuid(), at: new Date().toISOString(), type: 'remove', mistakeId: id }]));
  } catch { /* storage full */ }
  void syncMistakes(profileKey).catch(() => {});
}
export function getMistakeSyncCode(profileKey: string): string | null {
  try {
    const code = localStorage.getItem(secretKey(profileKey));
    return code && keyCodeIsValid(code) ? code : null;
  } catch { return null; }
}
export function createMistakeSyncCode(profileKey: string): string {
  const existing = getMistakeSyncCode(profileKey);
  if (existing) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const code = encode(bytes);
  localStorage.setItem(secretKey(profileKey), code);
  return code;
}
export function connectMistakeSyncCode(profileKey: string, code: string): void {
  const normalized = code.trim();
  if (!keyCodeIsValid(normalized)) throw new Error('رمز المزامنة غير صحيح. انسخه كاملًا من الجهاز الأول.');
  localStorage.setItem(secretKey(profileKey), normalized);
}
async function cryptoKey(code: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', decode(code) as BufferSource, 'AES-GCM', false, ['encrypt','decrypt']);
}
async function encrypt(op: MistakeOp, key: CryptoKey, profileKey: string): Promise<EncryptedEvent> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new TextEncoder().encode(JSON.stringify(op));
  const ciphertext = await crypto.subtle.encrypt(
    { name:'AES-GCM', iv, additionalData: new TextEncoder().encode(profileKey) }, key, bytes
  );
  return { eventId: op.eventId, iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) };
}
async function decrypt(item: EncryptedEvent, key: CryptoKey, profileKey: string): Promise<MistakeOp> {
  const clear = await crypto.subtle.decrypt(
    { name:'AES-GCM', iv: decode(item.iv) as BufferSource, additionalData: new TextEncoder().encode(profileKey) },
    key, decode(item.ciphertext) as BufferSource
  );
  const op = JSON.parse(new TextDecoder().decode(clear)) as MistakeOp;
  if (op.eventId !== item.eventId) throw new Error('invalid_event');
  return op;
}
async function request(payload: Record<string, unknown>): Promise<any> {
  const res = await fetch('/api/mistakes', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(payload), cache:'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error === 'sync_not_configured'
    ? 'المزامنة غير مفعّلة على السيرفر. لازم تطبيق ملف SQL وإعداد Supabase.'
    : data.error === 'schema_not_installed' ? 'جدول المزامنة لسه مش متعمل في Supabase. لازم تشغيل ملف SQL رقم 024.'
    : 'فشل الاتصال بمخزن المزامنة ('+(data.error || res.status)+')');
  return data;
}
const syncing = new Map<string, Promise<number>>();
export function syncMistakes(profileKey: string): Promise<number> {
  const running = syncing.get(profileKey);
  if (running) return running;
  const code = getMistakeSyncCode(profileKey);
  if (!code) return Promise.resolve(getMistakes(profileKey).length);
  const job = (async () => {
    const key = await cryptoKey(code);
    const args = { profileKey, syncKey:code };
    const encrypted: EncryptedEvent[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const response = await request({ ...args, action:'list', offset });
      if (!Array.isArray(response.events)) throw new Error('invalid_remote_events');
      encrypted.push(...response.events as EncryptedEvent[]);
      const next = response.nextOffset;
      if (next !== null && (!Number.isInteger(next) || next <= offset || next > 50000)) {
        throw new Error('invalid_remote_page');
      }
      offset = next === null ? null : next;
    }
    const remote = await Promise.all(encrypted.map(e=>decrypt(e,key,profileKey)));
    const uploadedIds = new Set(remote.map(e => e.eventId));
    let merged = mergeOps(readOps(profileKey), remote);
    saveOps(profileKey, merged);
    // Drain events added while synchronizing, without re-uploading an event ID.
    for (let round=0;round<4;round++) {
      const pending = readOps(profileKey).filter(op => !uploadedIds.has(op.eventId));
      if (!pending.length) break;
      for (let i=0;i<pending.length;i+=20) {
        const batch = pending.slice(i,i+20);
        const encryptedBatch = await Promise.all(batch.map(op => encrypt(op,key,profileKey)));
        await request({ ...args, action:'append', events:encryptedBatch });
        batch.forEach(op => uploadedIds.add(op.eventId));
      }
    }
    merged = mergeOps(readOps(profileKey), merged);
    saveOps(profileKey, merged);
    return materialize(merged).length;
  })();
  syncing.set(profileKey,job);
  void job.finally(()=>syncing.delete(profileKey)).catch(()=>{});
  return job;
}

export function pointsForAttempt(a: ExamAttemptRecord): number {
  return 10 + Math.round(Math.max(0, Math.min(100, a.percentage)) / 10) + (a.isPassed ? 10 : 0);
}
export function earnedBadges(attempts: ExamAttemptRecord[]): string[] {
  const badges = [];
  if (attempts.length >= 1) badges.push('🌱 أول امتحان');
  if (attempts.length >= 5) badges.push('🔥 مثابر');
  if (attempts.length >= 10) badges.push('🏆 عشرة امتحانات');
  if (attempts.some(a => a.percentage >= 90)) badges.push('⭐ متفوق');
  if (attempts.some(a => a.percentage === 100)) badges.push('💯 علامة كاملة');
  return badges;
}
export function improvement(attempts: ExamAttemptRecord[]): number | null {
  const sorted = [...attempts].sort((a,b) => a.createdAt.localeCompare(b.createdAt));
  if (sorted.length < 2) return null;
  return sorted[sorted.length - 1].percentage - sorted[0].percentage;
}
