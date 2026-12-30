import crypto from 'node:crypto';
import { z } from 'zod';
import { restRequest, serviceEnv, verifyAdminToken } from './_lib/adminAuth.js';

// Student reports about a question («السؤال ده غلط؟»).
//
// Writing is public: a student in the middle of an exam has no admin session.
// The row key is built here, not by the client, so one student can only ever
// have one row per question (a second tap updates that row instead of adding
// a duplicate). Reading the list back is admin-only: it carries names,
// committees and notes.

const KEY_PREFIX = 'question_report::';
const MAX_REPORTS = 2000;
const RATE_LIMIT = 40; // reports per IP per hour
const RATE_WINDOW_MS = 60 * 60 * 1000;

const PostSchema = z.object({
  questionId: z.string().min(1).max(120),
  questionText: z.string().min(1).max(4000),
  questionType: z.string().max(20).optional(),
  options: z.array(z.string().max(600)).max(8).optional(),
  correctAnswer: z.string().max(600).optional(),
  grade: z.string().max(8).optional(),
  subject: z.string().max(80).optional(),
  subjectTitle: z.string().max(160).optional(),
  track: z.string().max(40).optional(),
  section: z.string().max(80).optional(),
  reason: z.enum(['answer', 'unclear', 'incomplete', 'other']).optional(),
  note: z.string().max(1000).optional(),
  student: z.object({
    id: z.string().max(80).optional().nullable(),
    name: z.string().min(1).max(80),
    committee: z.string().min(1).max(20),
  }),
});

type PostBody = z.infer<typeof PostSchema>;

function hash(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 24);
}

function clean(value: string | undefined | null, max: number): string {
  if (!value) return '';
  return String(value).replace(/\s+/g, ' ').trim().slice(0, max);
}

const hits = new Map<string, { count: number; resetAt: number }>();

function overLimit(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

function clientIp(req: any): string {
  const forwarded = req.headers?.['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : String(forwarded || '');
  return first.split(',')[0].trim() || 'unknown';
}

function readBody(req: any): unknown {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return null;
    }
  }
  return null;
}

async function readExisting(key: string): Promise<any | null> {
  const response = await restRequest(`app_state?select=value&key=eq.${encodeURIComponent(key)}`, {
    method: 'GET',
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as Array<{ value?: any }>;
  return Array.isArray(rows) && rows.length ? rows[0].value ?? null : null;
}

async function writeReport(key: string, value: Record<string, unknown>): Promise<boolean> {
  const response = await restRequest('app_state?on_conflict=key', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: { key, value, updated_at: new Date().toISOString() },
  });
  return response.ok;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');

  const { url, key: serviceKey } = serviceEnv();
  if (!url || !serviceKey) {
    return res.status(503).json({ ok: false, error: 'إعدادات السيرفر غير مكتملة' });
  }

  if (req.method === 'POST') {
    const ip = clientIp(req);
    if (overLimit(ip)) {
      return res.status(429).json({ ok: false, error: 'بلاغات كتير في وقت قصير، جرّب بعد شوية' });
    }

    const parsed = PostSchema.safeParse(readBody(req));
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'البلاغ مش مكتمل' });
    }
    const body: PostBody = parsed.data;

    const questionKey = hash(`${clean(body.grade, 8)}|${clean(body.subject, 80)}|${body.questionId}`);
    const studentKey = hash(
      body.student.id
        ? `id:${body.student.id}`
        : `nm:${clean(body.student.name, 80)}|${clean(body.student.committee, 20)}`
    );
    const key = `${KEY_PREFIX}${questionKey}::${studentKey}`;
    const now = new Date().toISOString();

    try {
      const existing = await readExisting(key);
      const value = {
        questionKey,
        questionId: body.questionId,
        questionText: clean(body.questionText, 4000),
        questionType: clean(body.questionType, 20),
        options: (body.options || []).map((option) => String(option).slice(0, 600)),
        correctAnswer: clean(body.correctAnswer, 600),
        grade: clean(body.grade, 8),
        subject: clean(body.subject, 80),
        subjectTitle: clean(body.subjectTitle, 160),
        track: clean(body.track, 40),
        section: clean(body.section, 80),
        reason: body.reason || 'other',
        note: clean(body.note, 1000),
        studentId: body.student.id ? String(body.student.id).slice(0, 80) : '',
        studentName: clean(body.student.name, 80),
        studentCommittee: clean(body.student.committee, 20),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        reportCount: Number(existing?.reportCount || 0) + 1,
      };

      const saved = await writeReport(key, value);
      if (!saved) return res.status(502).json({ ok: false, error: 'فشل حفظ البلاغ' });
      return res.status(200).json({ ok: true, duplicate: Boolean(existing), key });
    } catch (e) {
      console.error('[question-reports] save failed', e);
      return res.status(502).json({ ok: false, error: 'تعذر الاتصال بقاعدة البيانات' });
    }
  }

  if (req.method === 'GET') {
    const token = req.headers?.['x-admin-token'] || req.query?.token;
    if (!verifyAdminToken(token)) {
      return res.status(401).json({ ok: false, error: 'انتهت جلسة الإدارة، سجل دخول مرة أخرى' });
    }

    try {
      const pattern = encodeURIComponent(`${KEY_PREFIX}*`);
      const response = await restRequest(
        `app_state?select=key,value&key=like.${pattern}&limit=${MAX_REPORTS}&order=updated_at.desc`,
        { method: 'GET' }
      );
      if (!response.ok) {
        return res.status(502).json({ ok: false, error: 'تعذر تحميل البلاغات' });
      }
      const rows = (await response.json()) as Array<{ key?: string; value?: any }>;
      const reports = rows
        .map((row) => row?.value)
        .filter((value) => value && typeof value === 'object')
        .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
      return res.status(200).json({ ok: true, generatedAt: new Date().toISOString(), reports });
    } catch (e) {
      console.error('[question-reports] list failed', e);
      return res.status(502).json({ ok: false, error: 'تعذر الاتصال بقاعدة البيانات' });
    }
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
