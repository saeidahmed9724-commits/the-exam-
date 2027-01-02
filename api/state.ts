import crypto from 'node:crypto';
import { z } from 'zod';
import { readAuthConfig, verifyAdminToken, serviceEnv, restRequest } from './_lib/adminAuth.js';
import { isTestName } from '../services/testIdentity.js';
import { validateCommittee, validateName } from '../services/studentValidation.js';

// A student identity written through this endpoint must be one the site accepts:
// a real name and a committee from 1 to 26. Old values on an identity-change row
// stay loose, so a student whose stored committee was out of range can still
// record the correction away from it.
const StudentNameField = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine((value) => validateName(value) === null, { message: 'invalid_student_name' });
const StudentCommitteeField = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .refine((value) => validateCommittee(value) === null, { message: 'invalid_committee' });

// Writes to public.app_state.
//
// Two kinds of callers share this endpoint:
//  - admin actions ('set' / 'delete' / 'list_reports') arrive with an admin
//    session token, because the browser's public key can no longer write these
//    keys (see supabase/001_lockdown_app_state.sql);
//  - 'report_question' is the one public write: a student reporting a wrong
//    question mid-exam has no admin session. Its key is built here, so one
//    student can only ever have one row per question.
// Everything runs with the service role key, which never leaves the server.

const KEY_RE = /^[A-Za-z0-9_:.\-]{1,200}$/;
const MAX_VALUE_BYTES = 4_000_000; // Vercel request body limit is ~4.5 MB
const RESERVED_PREFIXES = ['webpush:']; // push subscriptions and identity changes are managed by server APIs only
const IDENTITY_CHANGE_PREFIX = 'webpush:identity_change:';
const MAX_IDENTITY_CHANGES = 1000;
const IDENTITY_WRITE_LIMIT = 30;
const IDENTITY_WRITE_WINDOW_MS = 60_000;
const identityWrites = new Map<string, { count: number; resetAt: number }>();

const REPORT_PREFIX = 'question_report::';
const REPORT_REVIEW_PREFIX = 'question_report_review::';
// «السؤال اللي بلّغت عنه اتعدّل» notices. Keyed to the reporter's identity
// (name + committee), the same way a report is, so only that student sees it.
const NOTICE_PREFIX = 'question_fix_notice::';
const MAX_NOTICES_PER_STUDENT = 5;
const NOTICE_QUOTE_MAX = 160;
const MAX_REPORTS = 2000;
const REPORT_RATE_LIMIT = 40; // reports per IP per hour
const REPORT_RATE_WINDOW_MS = 60 * 60 * 1000;

const SetSchema = z.object({
  action: z.literal('set'),
  token: z.string().min(10).max(256),
  key: z.string().regex(KEY_RE),
  value: z.json(),
});

const DeleteSchema = z.object({
  action: z.literal('delete'),
  token: z.string().min(10).max(256),
  key: z.string().regex(KEY_RE),
});

const ListReportsSchema = z.object({
  action: z.literal('list_reports'),
  token: z.string().min(10).max(256).optional(),
  // The private registrations link carries this key; it authenticates the same
  // report tools without asking for the admin passcode again.
  accessKey: z.string().min(8).max(200).optional(),
});

const ReportSchema = z.object({
  action: z.literal('report_question'),
  questionId: z.string().min(1).max(120),
  // A merged multi-part card keeps its scenario in `context` and has no text of
  // its own, so either one can carry the question.
  questionText: z.string().max(4000),
  context: z.string().max(2500).optional(),
  questionType: z.string().max(20).optional(),
  options: z.array(z.string().max(600)).max(8).optional(),
  correctAnswer: z.string().max(600).optional(),
  grade: z.string().max(8).optional(),
  subject: z.string().max(80).optional(),
  subjectTitle: z.string().max(160).optional(),
  track: z.string().max(40).optional(),
  section: z.string().max(80).optional(),
  // «exam» while the paper is open, «results» from the results page review.
  source: z.enum(['exam', 'results']).optional(),
  reason: z.enum(['answer', 'unclear', 'incomplete', 'other']).optional(),
  note: z.string().max(1000).optional(),
  student: z.object({
    id: z.string().max(80).optional().nullable(),
    name: StudentNameField,
    committee: StudentCommitteeField,
  }),
});

const ClearReportsSchema = z.object({
  action: z.literal('clear_question_reports'),
  token: z.string().min(10).max(256).optional(),
  accessKey: z.string().min(8).max(200).optional(),
  // The question being fixed, plus any ids it used to have (a merged card may
  // have been two split rows before).
  questionIds: z.array(z.string().min(1).max(120)).min(1).max(20),
});

const SetReportReviewSchema = z.object({
  action: z.literal('set_report_review'),
  token: z.string().min(10).max(256).optional(),
  accessKey: z.string().min(8).max(200).optional(),
  // The stored app_state key of each report, as list_reports hands it back.
  reportIds: z.array(z.string().min(1).max(300)).min(1).max(200),
  reviewed: z.boolean(),
});

const DeleteReportSchema = z.object({
  action: z.literal('delete_report'),
  token: z.string().min(10).max(256).optional(),
  accessKey: z.string().min(8).max(200).optional(),
  reportId: z.string().min(1).max(300),
});

// «عدّل السؤال» from the reports page: he reads the reported question as it is
// in the bank right now, then saves the fix without opening the admin panel.
const GetQuestionSchema = z.object({
  action: z.literal('get_question'),
  token: z.string().min(10).max(256).optional(),
  accessKey: z.string().min(8).max(200).optional(),
  questionId: z.string().min(1).max(120),
});

const EditQuestionSchema = z.object({
  action: z.literal('edit_question'),
  token: z.string().min(10).max(256).optional(),
  accessKey: z.string().min(8).max(200).optional(),
  questionId: z.string().min(1).max(120),
  text: z.string().max(4000).optional(),
  context: z.string().max(2500).optional(),
  options: z.array(z.string().max(600)).min(2).max(8).optional(),
  correctAnswer: z.string().max(600).optional(),
  modelAnswer: z.string().max(4000).optional(),
});

// Public, like 'report_question': a student has no admin session. The identity
// they send is the same name + committee their report was stored under.
const MyNoticesSchema = z.object({
  action: z.literal('my_question_notices'),
  name: StudentNameField,
  committee: StudentCommitteeField,
});

const DismissNoticeSchema = z.object({
  action: z.literal('dismiss_question_notice'),
  name: StudentNameField,
  committee: StudentCommitteeField,
  noticeId: z.string().min(1).max(300),
});

const IdentityFields = z.object({
  oldName: z.string().trim().min(1).max(120),
  oldCommittee: z.string().trim().min(1).max(40),
  newName: StudentNameField,
  newCommittee: StudentCommitteeField,
});
const RecordIdentityChangeSchema = z.object({
  action: z.literal('record_identity_change'),
  ...IdentityFields.shape,
});
const ListIdentityChangesSchema = z.object({
  action: z.literal('list_identity_changes'),
  accessKey: z.string().min(8).max(200),
});
const StudentIdentityHistorySchema = z.object({
  action: z.literal('student_identity_history'),
  accessKey: z.string().min(8).max(200),
  name: z.string().trim().min(1).max(120),
  committee: z.string().trim().min(1).max(40),
});
const DeleteIdentityHistorySchema = z.object({
  action: z.literal('delete_identity_history'),
  accessKey: z.string().min(8).max(200),
  name: z.string().trim().min(1).max(120),
  committee: z.string().trim().min(1).max(40),
});

const RequestSchema = z.discriminatedUnion('action', [
  SetSchema,
  DeleteSchema,
  ListReportsSchema,
  ReportSchema,
  ClearReportsSchema,
  SetReportReviewSchema,
  DeleteReportSchema,
  GetQuestionSchema,
  EditQuestionSchema,
  MyNoticesSchema,
  DismissNoticeSchema,
  RecordIdentityChangeSchema,
  ListIdentityChangesSchema,
  StudentIdentityHistorySchema,
  DeleteIdentityHistorySchema,
]);

function hash(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 24);
}

function clean(value: string | undefined | null, max: number): string {
  if (!value) return '';
  return String(value).replace(/\s+/g, ' ').trim().slice(0, max);
}

const reportHits = new Map<string, { count: number; resetAt: number }>();

function reportOverLimit(ip: string): boolean {
  const now = Date.now();
  const entry = reportHits.get(ip);
  if (!entry || now > entry.resetAt) {
    reportHits.set(ip, { count: 1, resetAt: now + REPORT_RATE_WINDOW_MS });
    if (reportHits.size > 5000) reportHits.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > REPORT_RATE_LIMIT;
}

function clientIp(req: any): string {
  const forwarded = req.headers?.['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : String(forwarded || '');
  return first.split(',')[0].trim() || 'unknown';
}

async function saveQuestionReport(req: any, res: any, body: z.infer<typeof ReportSchema>) {
  if (!clean(body.questionText, 4000) && !clean(body.context, 2500)) {
    return res.status(400).json({ ok: false, error: 'البلاغ مش مكتمل' });
  }
  if (reportOverLimit(clientIp(req))) {
    return res.status(429).json({ ok: false, error: 'بلاغات كتير في وقت قصير، جرّب بعد شوية' });
  }

  const questionKey = hash(`${clean(body.grade, 8)}|${clean(body.subject, 80)}|${body.questionId}`);
  const studentKey = hash(
    body.student.id
      ? `id:${body.student.id}`
      : `nm:${clean(body.student.name, 80)}|${clean(body.student.committee, 20)}`
  );
  const key = `${REPORT_PREFIX}${questionKey}::${studentKey}`;
  const now = new Date().toISOString();

  const existingRes = await restRequest(`app_state?select=value&key=eq.${encodeURIComponent(key)}`, {
    method: 'GET',
  });
  let existing: any = null;
  if (existingRes.ok) {
    const rows = (await existingRes.json()) as Array<{ value?: any }>;
    existing = Array.isArray(rows) && rows.length ? rows[0].value ?? null : null;
  }

  const value = {
    questionKey,
    questionId: body.questionId,
    questionText: clean(body.questionText, 4000),
    context: clean(body.context, 2500),
    questionType: clean(body.questionType, 20),
    options: (body.options || []).map((option) => String(option).slice(0, 600)),
    correctAnswer: clean(body.correctAnswer, 600),
    grade: clean(body.grade, 8),
    subject: clean(body.subject, 80),
    subjectTitle: clean(body.subjectTitle, 160),
    track: clean(body.track, 40),
    section: clean(body.section, 80),
    source: body.source === 'results' ? 'results' : 'exam',
    reason: body.reason || 'other',
    note: clean(body.note, 1000),
    studentId: body.student.id ? String(body.student.id).slice(0, 80) : '',
    studentName: clean(body.student.name, 80),
    studentCommittee: clean(body.student.committee, 20),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    reportCount: Number(existing?.reportCount || 0) + 1,
  };

  const saved = await restRequest('app_state?on_conflict=key', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: { key, value, updated_at: now },
  });
  if (!saved.ok) {
    console.error('[state] report save failed', saved.status, (await saved.text().catch(() => '')).slice(0, 200));
    return res.status(502).json({ ok: false, error: 'فشل حفظ البلاغ' });
  }
  return res.status(200).json({ ok: true, duplicate: Boolean(existing) });
}

function timingSafeText(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * The private registrations link carries the dashboard key. It is the same
 * unguessable secret public.admin_registrations() checks, so the reports tools
 * can be opened from that link without asking for the admin passcode again.
 */
async function registrationsKeyOk(candidate: string | undefined): Promise<boolean> {
  if (!candidate) return false;
  const response = await restRequest('private_config?select=value&key=eq.registrations_key', {
    method: 'GET',
  });
  if (!response.ok) return false;
  const rows = (await response.json().catch(() => [])) as Array<{ value?: string }>;
  const stored = Array.isArray(rows) && rows.length ? String(rows[0]?.value || '') : '';
  return Boolean(stored) && timingSafeText(stored, candidate);
}

async function reportsAuthorized(body: { token?: string; accessKey?: string }): Promise<boolean> {
  if (body.token && verifyAdminToken(body.token)) return true;
  if (!body.accessKey) return false;
  const ok = await registrationsKeyOk(body.accessKey);
  if (!ok) await new Promise((resolve) => setTimeout(resolve, 500));
  return ok;
}

// ---------------------------------------------------------------------------
// Private identity-change history in the reserved app_state namespace.
// ---------------------------------------------------------------------------

type StoredIdentityChange = {
  id: string;
  oldStudentId: string;
  newStudentId: string;
  oldName: string;
  oldCommittee: string;
  newName: string;
  newCommittee: string;
  createdAt: string;
};
type IdentityChangeRow = { key?: string; value?: StoredIdentityChange };

function identityWriteOverLimit(ip: string): boolean {
  const now = Date.now();
  const current = identityWrites.get(ip);
  if (!current || now >= current.resetAt) {
    identityWrites.set(ip, { count: 1, resetAt: now + IDENTITY_WRITE_WINDOW_MS });
    if (identityWrites.size > 5000) identityWrites.clear();
    return false;
  }
  current.count += 1;
  return current.count > IDENTITY_WRITE_LIMIT;
}

async function findStudentId(name: string, committee: string): Promise<string | null> {
  const query = new URLSearchParams({
    select: 'id',
    name: `eq.${clean(name, 120)}`,
    committee: `eq.${clean(committee, 40)}`,
    limit: '1',
  });
  const response = await restRequest(`students?${query.toString()}`, { method: 'GET' });
  if (!response.ok) throw new Error('identity_student_lookup_failed');
  const rows = (await response.json().catch(() => [])) as Array<{ id?: string }>;
  const id = Array.isArray(rows) && rows.length ? String(rows[0]?.id || '') : '';
  return id || null;
}

function validStoredIdentityChange(value: unknown): value is StoredIdentityChange {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<StoredIdentityChange>;
  return (
    typeof item.id === 'string' &&
    typeof item.oldStudentId === 'string' &&
    typeof item.newStudentId === 'string' &&
    typeof item.oldName === 'string' &&
    typeof item.oldCommittee === 'string' &&
    typeof item.newName === 'string' &&
    typeof item.newCommittee === 'string' &&
    typeof item.createdAt === 'string' &&
    !isTestName(item.oldName) &&
    !isTestName(item.newName)
  );
}

async function readIdentityChangeRows(): Promise<IdentityChangeRow[]> {
  const query = new URLSearchParams({
    select: 'key,value',
    key: `like.${IDENTITY_CHANGE_PREFIX}*`,
    limit: String(MAX_IDENTITY_CHANGES),
    order: 'updated_at.desc',
  });
  const response = await restRequest(`app_state?${query.toString()}`, { method: 'GET' });
  if (!response.ok) throw new Error('identity_history_read_failed');
  const rows = (await response.json().catch(() => [])) as IdentityChangeRow[];
  return Array.isArray(rows)
    ? rows.filter((row) => row?.key?.startsWith(IDENTITY_CHANGE_PREFIX) && validStoredIdentityChange(row.value))
    : [];
}

function linkedIdentityChangeRows(rows: IdentityChangeRow[], startIds: Set<string>): IdentityChangeRow[] {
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

function publicIdentityChanges(rows: IdentityChangeRow[]) {
  return rows
    .map((row) => row.value)
    .filter((value): value is StoredIdentityChange => validStoredIdentityChange(value))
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

async function recordIdentityChange(
  req: any,
  res: any,
  body: z.infer<typeof RecordIdentityChangeSchema>
) {
  const oldName = clean(body.oldName, 120);
  const oldCommittee = clean(body.oldCommittee, 40);
  const newName = clean(body.newName, 120);
  const newCommittee = clean(body.newCommittee, 40);
  if (
    identityWriteOverLimit(clientIp(req)) ||
    isTestName(oldName) ||
    isTestName(newName) ||
    !oldName || !oldCommittee || !newName || !newCommittee ||
    /[0-9]/.test(newName) || !/^\d+$/.test(newCommittee) ||
    (oldName.toLowerCase() === newName.toLowerCase() && oldCommittee === newCommittee)
  ) {
    return res.status(200).json({ ok: true, recorded: false });
  }

  // One profile per student: an edit keeps the same row and only renames it,
  // so the old name no longer resolves to a row of its own. That is the normal
  // case now, and it is still a name change worth recording — the same student
  // id carries it. Only an edit whose new identity matches no row at all is
  // dropped, because there is nothing to attach it to.
  const newStudentId = await findStudentId(newName, newCommittee);
  if (!newStudentId) return res.status(200).json({ ok: true, recorded: false });
  const oldStudentId = (await findStudentId(oldName, oldCommittee)) || newStudentId;

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const value: StoredIdentityChange = {
    id,
    oldStudentId,
    newStudentId,
    oldName,
    oldCommittee,
    newName,
    newCommittee,
    createdAt,
  };
  const saved = await restRequest('app_state?on_conflict=key', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: { key: `${IDENTITY_CHANGE_PREFIX}${id}`, value, updated_at: createdAt },
  });
  if (!saved.ok) throw new Error('identity_history_write_failed');
  return res.status(200).json({ ok: true, recorded: true });
}

async function handleIdentityHistory(res: any, body: z.infer<typeof ListIdentityChangesSchema | typeof StudentIdentityHistorySchema | typeof DeleteIdentityHistorySchema>) {
  const rows = await readIdentityChangeRows();
  if (body.action === 'list_identity_changes') {
    return res.status(200).json({ ok: true, changes: publicIdentityChanges(rows) });
  }
  if (body.action === 'student_identity_history') {
    const studentId = await findStudentId(body.name, body.committee);
    if (!studentId) return res.status(200).json({ ok: true, changes: [] });
    return res.status(200).json({ ok: true, changes: publicIdentityChanges(linkedIdentityChangeRows(rows, new Set([studentId]))) });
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
  const deleting = linkedIdentityChangeRows(rows, seedIds);
  let deleted = 0;
  for (const row of deleting) {
    if (!row.key) continue;
    const query = new URLSearchParams({ key: `eq.${row.key}` });
    const response = await restRequest(`app_state?${query.toString()}`, { method: 'DELETE' });
    if (response.ok) deleted += 1;
    else throw new Error('identity_history_delete_failed');
  }
  return res.status(200).json({ ok: true, deleted });
}

// ---------------------------------------------------------------------------
// «السؤال اللي بلّغت عنه اتعدّل» notices
// ---------------------------------------------------------------------------

/** Same identity hash a report uses when the device has no student id. */
function studentNoticeOwner(name: string, committee: string): string {
  return hash(`nm:${clean(name, 80)}|${clean(committee, 20)}`);
}

function noticePrefixFor(name: string, committee: string): string {
  return `${NOTICE_PREFIX}${studentNoticeOwner(name, committee)}::`;
}

/** A short quote of the reported question, so the card names the right one. */
function noticeQuote(value: any): string {
  const text = clean(value?.questionText, 400) || clean(value?.context, 400);
  return text.slice(0, NOTICE_QUOTE_MAX);
}

/** Keeps a student's cards to the newest few so they never pile up. */
async function trimNotices(prefix: string) {
  const response = await restRequest(
    `app_state?select=key&key=like.${encodeURIComponent(`${prefix}*`)}&limit=50&order=updated_at.desc`,
    { method: 'GET' }
  );
  if (!response.ok) return;
  const keys = ((await response.json().catch(() => [])) as Array<{ key?: string }>)
    .map((row) => String(row?.key || ''))
    .filter(Boolean);
  for (const key of keys.slice(MAX_NOTICES_PER_STUDENT)) {
    await restRequest(`app_state?key=eq.${encodeURIComponent(key)}`, { method: 'DELETE' });
  }
}

/**
 * One notice per cleared report, in the reporter's own row. Push to a single
 * student is not possible (one Android topic), so the site delivers it instead.
 */
async function createFixNotices(rows: Array<{ key?: string; value?: any }>) {
  const now = new Date().toISOString();
  for (const row of rows) {
    const reportKey = String(row?.key || '');
    const value = row?.value || {};
    const name = clean(value.studentName, 80);
    const committee = clean(value.studentCommittee, 20);
    if (!reportKey || !name || !committee) continue;
    const prefix = noticePrefixFor(name, committee);
    const notice = {
      questionId: String(value.questionId || ''),
      grade: String(value.grade || ''),
      subjectTitle: clean(value.subjectTitle, 160) || clean(value.subject, 80),
      questionQuote: noticeQuote(value),
      fixedAt: now,
      reportKey,
    };
    const saved = await restRequest('app_state?on_conflict=key', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: { key: `${prefix}${hash(reportKey)}`, value: notice, updated_at: now },
    });
    if (!saved.ok) {
      console.error('[state] notice save failed', saved.status);
      continue;
    }
    await trimNotices(prefix);
  }
}

async function listStudentNotices(res: any, name: string, committee: string) {
  const prefix = noticePrefixFor(name, committee);
  const response = await restRequest(
    `app_state?select=key,value&key=like.${encodeURIComponent(`${prefix}*`)}&limit=20&order=updated_at.desc`,
    { method: 'GET' }
  );
  if (!response.ok) {
    return res.status(502).json({ ok: false, error: 'تعذر تحميل التنبيهات' });
  }
  const rows = (await response.json()) as Array<{ key?: string; value?: any }>;
  const notices = rows
    .filter((row) => row?.value && typeof row.value === 'object')
    .map((row) => ({ ...row.value, noticeId: String(row.key || '') }))
    .sort((a, b) => String(b.fixedAt || '').localeCompare(String(a.fixedAt || '')));
  return res.status(200).json({ ok: true, notices });
}

async function dismissStudentNotice(
  res: any,
  name: string,
  committee: string,
  noticeId: string
) {
  // Only a row that belongs to this identity can be removed.
  if (!noticeId.startsWith(noticePrefixFor(name, committee))) {
    return res.status(400).json({ ok: false, error: 'تنبيه غير معروف' });
  }
  const del = await restRequest(`app_state?key=eq.${encodeURIComponent(noticeId)}`, { method: 'DELETE' });
  if (!del.ok) {
    return res.status(502).json({ ok: false, error: 'فشل الحذف' });
  }
  return res.status(200).json({ ok: true });
}

async function deleteReportsForQuestions(questionIds: string[]): Promise<number> {
  const pattern = encodeURIComponent(`${REPORT_PREFIX}*`);
  const response = await restRequest(
    `app_state?select=key,value&key=like.${pattern}&limit=${MAX_REPORTS}`,
    { method: 'GET' }
  );
  if (!response.ok) throw new Error('reports_read_failed');
  const rows = (await response.json()) as Array<{ key?: string; value?: any }>;
  // Match on the stored question id: it does not depend on the grade/subject the
  // student's device happened to send. `id_*` also catches a card that used to be
  // split into numbered rows before it was merged.
  const matched = rows.filter((row) => {
    const questionId = String(row?.value?.questionId || '');
    if (!questionId) return false;
    return questionIds.some((id) => questionId === id || questionId.startsWith(`${id}_`));
  });
  const keys = matched.map((row) => row.key).filter((key): key is string => Boolean(key));

  // The question was just fixed: leave each reporter a notice they will see on
  // their next visit, before the report itself is gone.
  if (matched.length) {
    try {
      await createFixNotices(matched);
    } catch (e) {
      console.error('[state] fix notices failed', e);
    }
  }

  let deleted = 0;
  for (const key of keys) {
    const del = await restRequest(`app_state?key=eq.${encodeURIComponent(key)}`, { method: 'DELETE' });
    if (del.ok) {
      deleted += 1;
      // The «اتُراجع» mark belongs to the report: drop it with the report.
      await restRequest(`app_state?key=eq.${encodeURIComponent(REPORT_REVIEW_PREFIX + key)}`, {
        method: 'DELETE',
      });
    }
  }
  return deleted;
}

async function clearQuestionReports(res: any, questionIds: string[]) {
  try {
    const deleted = await deleteReportsForQuestions(questionIds);
    return res.status(200).json({ ok: true, deleted });
  } catch (e) {
    console.error('[state] clear reports failed', e);
    return res.status(502).json({ ok: false, error: 'تعذر تحميل البلاغات' });
  }
}

// ---------------------------------------------------------------------------
// «عدّل السؤال» on the reports page
// ---------------------------------------------------------------------------

const QUESTION_BANK_KEY = 'custom_grade_questions';
const BANK_GRADES = ['1', '2', '3'] as const;

type BankQuestion = Record<string, any>;

/**
 * Finds the question a report points at inside the shared bank, exactly as it
 * is stored now (not the copy the student's report froze). A report about a
 * card that used to be split into numbered rows carries `id_I`, so the base id
 * is matched too.
 */
async function locateBankQuestion(
  questionId: string
): Promise<{ bank: Record<string, any>; grade: string; index: number; question: BankQuestion } | null> {
  const read = await restRequest(
    `app_state?select=key,value&key=eq.${encodeURIComponent(QUESTION_BANK_KEY)}`,
    { method: 'GET' }
  );
  if (!read.ok) throw new Error('bank_read_failed');
  const rows = (await read.json().catch(() => [])) as Array<{ key?: string; value?: any }>;
  const bank = Array.isArray(rows) && rows[0]?.value && typeof rows[0].value === 'object'
    ? (rows[0].value as Record<string, any>)
    : null;
  if (!bank) return null;

  for (const grade of BANK_GRADES) {
    const list: BankQuestion[] = Array.isArray(bank[grade]) ? bank[grade] : [];
    const index = list.findIndex((q) => {
      const id = String(q?.id || '');
      if (!id) return false;
      return id === questionId || questionId.startsWith(`${id}_`);
    });
    if (index >= 0) return { bank, grade, index, question: list[index] };
  }
  return null;
}

/** The editable shape the dashboard needs: never the whole bank. */
function publicQuestion(question: BankQuestion, grade: string) {
  return {
    questionId: String(question.id || ''),
    grade,
    type: String(question.type || 'MCQ'),
    text: String(question.text || ''),
    context: String(question.context || ''),
    options: Array.isArray(question.options) ? question.options.map((o: any) => String(o ?? '')) : [],
    correctAnswer: String(question.correctAnswer ?? ''),
    modelAnswer: String(question.modelAnswer || ''),
    hasParts: Array.isArray(question.parts) && question.parts.length > 0,
  };
}

async function readBankQuestion(res: any, questionId: string) {
  try {
    const found = await locateBankQuestion(questionId);
    if (!found) {
      return res.status(404).json({ ok: false, error: 'السؤال ده مش موجود في البنك — يمكن اتمسح' });
    }
    return res.status(200).json({ ok: true, question: publicQuestion(found.question, found.grade) });
  } catch (e) {
    console.error('[state] read question failed', e);
    return res.status(502).json({ ok: false, error: 'تعذر تحميل السؤال من البنك' });
  }
}

async function editBankQuestion(res: any, body: z.infer<typeof EditQuestionSchema>) {
  let found: Awaited<ReturnType<typeof locateBankQuestion>>;
  try {
    found = await locateBankQuestion(body.questionId);
  } catch (e) {
    console.error('[state] edit question read failed', e);
    return res.status(502).json({ ok: false, error: 'تعذر تحميل بنك الأسئلة' });
  }
  if (!found) {
    return res.status(404).json({ ok: false, error: 'السؤال ده مش موجود في البنك — يمكن اتمسح' });
  }

  const { bank, grade, index, question } = found;
  const next: BankQuestion = { ...question };

  if (typeof body.text === 'string') {
    const text = body.text.trim().slice(0, 4000);
    if (!text) return res.status(400).json({ ok: false, error: 'نص السؤال مش ممكن يفضل فاضي' });
    next.text = text;
  }
  if (typeof body.context === 'string') {
    const context = body.context.trim().slice(0, 2500);
    if (context) next.context = context;
    else delete next.context;
  }

  // A multi-statement card keeps its own per-statement choices and answers; the
  // flat editor cannot describe it, so only the text/context change there.
  const hasParts = Array.isArray(question.parts) && question.parts.length > 0;
  const type = String(next.type || 'MCQ');

  if (!hasParts && type === 'MCQ' && Array.isArray(body.options)) {
    const options = body.options.map((option) => String(option ?? '').trim().slice(0, 600));
    if (options.length < 2 || options.some((option) => !option)) {
      return res.status(400).json({ ok: false, error: 'كل الاختيارات لازم تكون مكتوبة (٢ على الأقل)' });
    }
    const answer = Number(typeof body.correctAnswer === 'string' ? body.correctAnswer.trim() : next.correctAnswer);
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) {
      return res.status(400).json({ ok: false, error: 'اختار الإجابة الصح من الاختيارات' });
    }
    next.options = options;
    next.correctAnswer = String(answer);
  } else if (!hasParts && type === 'TF' && typeof body.correctAnswer === 'string') {
    const answer = body.correctAnswer.trim();
    if (answer !== 'true' && answer !== 'false') {
      return res.status(400).json({ ok: false, error: 'اختار صح أو خطأ' });
    }
    next.correctAnswer = answer;
  } else if (type === 'ESSAY' && typeof body.modelAnswer === 'string') {
    const model = body.modelAnswer.trim().slice(0, 4000);
    next.modelAnswer = model;
    next.correctAnswer = model;
  }

  const list: BankQuestion[] = Array.isArray(bank[grade]) ? [...bank[grade]] : [];
  list[index] = next;
  const nextBank = { ...bank, [grade]: list };

  const saved = await restRequest('app_state?on_conflict=key', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: { key: QUESTION_BANK_KEY, value: nextBank, updated_at: new Date().toISOString() },
  });
  if (!saved.ok) {
    console.error('[state] question save failed', saved.status);
    return res.status(502).json({ ok: false, error: 'مقدرناش نحفظ التعديل في بنك الأسئلة' });
  }

  // The fix is in the bank: close the reports about it. Each reporter also gets
  // the «السؤال اللي بلّغت عنه اتعدّل» notice on their next visit.
  let deletedReports = 0;
  try {
    deletedReports = await deleteReportsForQuestions(
      [body.questionId, String(question.id || '')].filter(Boolean)
    );
  } catch (e) {
    console.error('[state] reports clear after edit failed', e);
  }

  return res.status(200).json({
    ok: true,
    question: publicQuestion(next, grade),
    deletedReports,
  });
}

/** Deletes one report by its exact stored key (no id matching involved). */
async function deleteOneReport(res: any, reportId: string) {
  if (!reportId.startsWith(REPORT_PREFIX)) {
    return res.status(400).json({ ok: false, error: 'بلاغ غير معروف' });
  }
  const del = await restRequest(`app_state?key=eq.${encodeURIComponent(reportId)}`, { method: 'DELETE' });
  if (!del.ok) {
    return res.status(502).json({ ok: false, error: 'فشل الحذف' });
  }
  await restRequest(`app_state?key=eq.${encodeURIComponent(REPORT_REVIEW_PREFIX + reportId)}`, {
    method: 'DELETE',
  });
  return res.status(200).json({ ok: true, deleted: 1 });
}

/** Sets or clears the «اتُراجع» mark on the given reports. */
async function setReportReview(res: any, reportIds: string[], reviewed: boolean) {
  const ids = reportIds.filter((id) => id.startsWith(REPORT_PREFIX)).slice(0, 200);
  if (!ids.length) return res.status(400).json({ ok: false, error: 'بلاغ غير معروف' });
  const now = new Date().toISOString();
  let updated = 0;
  for (const id of ids) {
    const reviewKey = REPORT_REVIEW_PREFIX + id;
    if (reviewed) {
      const saved = await restRequest('app_state?on_conflict=key', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: { key: reviewKey, value: { reportId: id, reviewedAt: now }, updated_at: now },
      });
      if (saved.ok) updated += 1;
    } else {
      const removed = await restRequest(`app_state?key=eq.${encodeURIComponent(reviewKey)}`, {
        method: 'DELETE',
      });
      if (removed.ok) updated += 1;
    }
  }
  return res.status(200).json({ ok: true, updated });
}

async function listQuestionReports(res: any) {
  const pattern = encodeURIComponent(`${REPORT_PREFIX}*`);
  const response = await restRequest(
    `app_state?select=key,value&key=like.${pattern}&limit=${MAX_REPORTS}&order=updated_at.desc`,
    { method: 'GET' }
  );
  if (!response.ok) {
    return res.status(502).json({ ok: false, error: 'تعذر تحميل البلاغات' });
  }
  const rows = (await response.json()) as Array<{ key?: string; value?: any }>;

  // Which reports he has already looked at («اتُراجع»).
  const reviewedKeys = new Set<string>();
  const reviewRes = await restRequest(
    `app_state?select=key&key=like.${encodeURIComponent(`${REPORT_REVIEW_PREFIX}*`)}&limit=5000`,
    { method: 'GET' }
  );
  if (reviewRes.ok) {
    const marks = (await reviewRes.json().catch(() => [])) as Array<{ key?: string }>;
    for (const mark of Array.isArray(marks) ? marks : []) {
      const key = String(mark?.key || '');
      if (key.startsWith(REPORT_REVIEW_PREFIX)) {
        reviewedKeys.add(key.slice(REPORT_REVIEW_PREFIX.length));
      }
    }
  }

  const reports = rows
    .filter((row) => row?.value && typeof row.value === 'object')
    .map((row) => ({
      ...row.value,
      reportId: String(row.key || ''),
      reviewed: reviewedKeys.has(String(row.key || '')),
    }))
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return res.status(200).json({ ok: true, generatedAt: new Date().toISOString(), reports });
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const cfg = readAuthConfig();
  const { url, key: serviceKey } = serviceEnv();
  if (!cfg.ok || !url || !serviceKey) {
    console.error('[state] misconfigured:', cfg.ok ? 'service role key / url missing' : cfg.reason);
    return res.status(503).json({ ok: false, error: 'إعدادات السيرفر غير مكتملة' });
  }

  const parsed = RequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'طلب غير صالح' });
  }

  // The one public action: a student reporting a wrong question.
  if (parsed.data.action === 'report_question') {
    try {
      return await saveQuestionReport(req, res, parsed.data);
    } catch (e) {
      console.error('[state] report error', e);
      return res.status(502).json({ ok: false, error: 'تعذر الاتصال بقاعدة البيانات' });
    }
  }

  // Public too: the student's own «اتعدّل السؤال» notices, keyed to the same
  // name + committee their report was stored under.
  if (parsed.data.action === 'my_question_notices') {
    try {
      return await listStudentNotices(res, parsed.data.name, parsed.data.committee);
    } catch (e) {
      console.error('[state] notices error', e);
      return res.status(502).json({ ok: false, error: 'تعذر الاتصال بقاعدة البيانات' });
    }
  }

  if (parsed.data.action === 'dismiss_question_notice') {
    try {
      return await dismissStudentNotice(
        res,
        parsed.data.name,
        parsed.data.committee,
        parsed.data.noticeId
      );
    } catch (e) {
      console.error('[state] notice dismiss error', e);
      return res.status(502).json({ ok: false, error: 'تعذر الاتصال بقاعدة البيانات' });
    }
  }

  if (parsed.data.action === 'record_identity_change') {
    try {
      return await recordIdentityChange(req, res, parsed.data);
    } catch (e) {
      console.error('[state] identity change record error', e);
      return res.status(502).json({ ok: false, error: 'تعذر حفظ سجل تعديلات البيانات' });
    }
  }

  const isIdentityHistoryAction =
    parsed.data.action === 'list_identity_changes' ||
    parsed.data.action === 'student_identity_history' ||
    parsed.data.action === 'delete_identity_history';
  if (isIdentityHistoryAction) {
    const body = parsed.data as z.infer<
      typeof ListIdentityChangesSchema | typeof StudentIdentityHistorySchema | typeof DeleteIdentityHistorySchema
    >;
    if (!(await registrationsKeyOk(body.accessKey))) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return res.status(401).json({ ok: false, error: 'الرابط مش صح' });
    }
    try {
      return await handleIdentityHistory(res, body);
    } catch (e) {
      console.error('[state] identity history request failed', e);
      return res.status(502).json({ ok: false, error: 'تعذر تحميل أو حذف سجل تعديلات البيانات' });
    }
  }

  // Question reports live on the private registrations dashboard: the link's own
  // key authorises them, so no second passcode is needed there. The admin panel
  // keeps working with its session token.
  const isReportAction =
    parsed.data.action === 'list_reports' ||
    parsed.data.action === 'clear_question_reports' ||
    parsed.data.action === 'set_report_review' ||
    parsed.data.action === 'delete_report' ||
    parsed.data.action === 'get_question' ||
    parsed.data.action === 'edit_question';

  if (isReportAction) {
    const body = parsed.data as {
      action: string;
      token?: string;
      accessKey?: string;
      questionIds?: string[];
      reportIds?: string[];
      reviewed?: boolean;
      reportId?: string;
      questionId?: string;
    };
    if (!(await reportsAuthorized(body))) {
      return res.status(401).json({ ok: false, error: 'محتاج تفتح الصفحة من رابط الإدارة' });
    }
    try {
      if (body.action === 'list_reports') return await listQuestionReports(res);
      if (body.action === 'clear_question_reports') {
        return await clearQuestionReports(res, body.questionIds || []);
      }
      if (body.action === 'set_report_review') {
        return await setReportReview(res, body.reportIds || [], Boolean(body.reviewed));
      }
      if (body.action === 'get_question') {
        return await readBankQuestion(res, String(body.questionId || ''));
      }
      if (body.action === 'edit_question') {
        return await editBankQuestion(res, parsed.data as z.infer<typeof EditQuestionSchema>);
      }
      return await deleteOneReport(res, String(body.reportId || ''));
    } catch (e) {
      console.error('[state] reports error', e);
      return res.status(502).json({ ok: false, error: 'تعذر الاتصال بقاعدة البيانات' });
    }
  }

  // Everything left is an admin write. The explicit guard keeps the union
  // narrowed to 'set' / 'delete', which are the only variants carrying the
  // session token and the key; the aliased checks above do not narrow for tsc.
  if (parsed.data.action !== 'set' && parsed.data.action !== 'delete') {
    return res.status(400).json({ ok: false, error: 'طلب غير صالح' });
  }

  if (!verifyAdminToken(parsed.data.token)) {
    return res.status(401).json({ ok: false, error: 'انتهت جلسة الإدارة، سجل دخول مرة أخرى' });
  }

  const { key } = parsed.data;
  if (RESERVED_PREFIXES.some((p) => key.startsWith(p))) {
    return res.status(403).json({ ok: false, error: 'مفتاح محجوز' });
  }

  try {
    if (parsed.data.action === 'set') {
      const size = Buffer.byteLength(JSON.stringify(parsed.data.value));
      if (size > MAX_VALUE_BYTES) {
        return res.status(413).json({ ok: false, error: 'القيمة كبيرة جداً' });
      }
      const r = await restRequest('app_state?on_conflict=key', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: { key, value: parsed.data.value, updated_at: new Date().toISOString() },
      });
      if (!r.ok) {
        console.error('[state] set failed', r.status, (await r.text().catch(() => '')).slice(0, 200));
        return res.status(502).json({ ok: false, error: 'فشل الحفظ' });
      }
      return res.status(200).json({ ok: true });
    }

    const r = await restRequest(`app_state?key=eq.${encodeURIComponent(key)}`, { method: 'DELETE' });
    if (!r.ok) {
      console.error('[state] delete failed', r.status);
      return res.status(502).json({ ok: false, error: 'فشل الحذف' });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[state] error', e);
    return res.status(502).json({ ok: false, error: 'تعذر الاتصال بقاعدة البيانات' });
  }
}
