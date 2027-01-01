import { Question, Grade } from '../types';
import { loadIdentity } from './registrationService';
import { getSubjectsForGrade, mergeSiteSettings } from './siteSettings';

/** What the student can pick as «إيه الغلط؟». Sending is optional either way. */
export type ReportReason = 'answer' | 'unclear' | 'incomplete' | 'other';

export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'answer', label: 'الإجابة غلط' },
  { id: 'unclear', label: 'السؤال مش واضح' },
  { id: 'incomplete', label: 'السؤال ناقص' },
  { id: 'other', label: 'حاجة تانية' },
];

export function reportReasonLabel(reason: string | null | undefined): string {
  return REPORT_REASONS.find((item) => item.id === reason)?.label || 'حاجة تانية';
}

/** A report as it comes back to the admin panel. */
export interface QuestionReportRow {
  questionKey: string;
  questionId: string;
  questionText: string;
  context?: string;
  questionType?: string;
  options?: string[];
  correctAnswer?: string;
  grade?: string;
  subject?: string;
  subjectTitle?: string;
  track?: string;
  section?: string;
  reason?: string;
  note?: string;
  studentId?: string;
  studentName?: string;
  studentCommittee?: string;
  createdAt: string;
  updatedAt: string;
  reportCount: number;
  /** The stored report key: what the reviewed mark and the delete work on. */
  reportId?: string;
  /** True when he has already looked at this report («اتُراجع»). */
  reviewed?: boolean;
  /** «exam» = sent mid-exam, «results» = sent from the results page. */
  source?: string;
}

/** Either an admin session token or the private dashboard link's key. */
export interface ReportsAuth {
  token?: string | null;
  accessKey?: string | null;
}

function authBody(auth: ReportsAuth): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (auth.token) body.token = auth.token;
  if (auth.accessKey) body.accessKey = auth.accessKey;
  return body;
}

function hasAuth(auth: ReportsAuth): boolean {
  return Boolean(auth.token || auth.accessKey);
}

const QUEUE_KEY = 'exam_question_reports_queue_v1';

interface QueuedReport {
  payload: Record<string, unknown>;
  queuedAt: string;
}

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readQueue(): QueuedReport[] {
  try {
    const raw = readLocal(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedReport[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(-30)));
  } catch {
    /* ignore */
  }
}

function storedGrade(): Grade {
  const saved = readLocal('selectedGrade');
  return saved === '1' || saved === '2' || saved === '3' ? (saved as Grade) : '1';
}

/** The Arabic subject name, preferring the site's own subject settings. */
function resolveSubjectTitle(subjectId: string | null): string {
  if (!subjectId) return '';
  try {
    const raw = readLocal('site_settings');
    if (raw) {
      const settings = mergeSiteSettings(JSON.parse(raw));
      const match = getSubjectsForGrade(settings, storedGrade()).find((item) => item.id === subjectId);
      if (match?.title) return match.title;
    }
  } catch {
    /* fall through to the raw id */
  }
  return subjectId;
}

function buildPayload(
  question: Question,
  sectionTitle: string,
  note: string,
  reason: ReportReason | null,
  source: 'exam' | 'results'
) {
  const identity = loadIdentity();
  if (!identity) return null;

  const grade = storedGrade();
  const subjectId = question.subject || readLocal('selectedSubject') || '';
  const track = question.branch || identity.branch || '';

  return {
    questionId: question.id,
    questionText: question.text || '',
    context: question.context || '',
    questionType: question.type,
    options: question.options || [],
    correctAnswer: question.correctAnswer,
    grade,
    subject: subjectId,
    subjectTitle: resolveSubjectTitle(subjectId),
    track,
    section: sectionTitle,
    source,
    reason: reason || undefined,
    note: note.trim(),
    student: {
      id: identity.id || '',
      name: identity.name,
      committee: identity.committee,
    },
  };
}

async function postReport(payload: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'report_question', ...payload }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Sends the reports that were written while the connection was down. */
async function flushQueue(): Promise<void> {
  const queue = readQueue();
  if (!queue.length) return;
  const remaining: QueuedReport[] = [];
  for (const item of queue) {
    const sent = await postReport(item.payload);
    if (!sent) remaining.push(item);
  }
  writeQueue(remaining);
}

/**
 * Sends one report about the current question. Never throws: the exam keeps
 * running whatever happens here, and a report that could not be sent is kept
 * on the device and retried later.
 */
export async function sendQuestionReport(
  question: Question,
  sectionTitle: string,
  note: string,
  reason: ReportReason | null,
  source: 'exam' | 'results' = 'exam'
): Promise<{ ok: boolean; queued?: boolean }> {
  const payload = buildPayload(question, sectionTitle, note, reason, source);
  if (!payload) return { ok: false };

  void flushQueue();

  const sent = await postReport(payload);
  if (sent) return { ok: true };

  const queue = readQueue();
  queue.push({ payload, queuedAt: new Date().toISOString() });
  writeQueue(queue);
  return { ok: false, queued: true };
}

/** Admin side: the full list of reports, newest first. */
export async function fetchQuestionReports(
  auth: ReportsAuth
): Promise<{ ok: boolean; reports: QuestionReportRow[]; error?: string }> {
  if (!hasAuth(auth)) return { ok: false, reports: [], error: 'محتاج تفتح الصفحة من رابط الإدارة' };
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'list_reports', ...authBody(auth) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, reports: [], error: data?.error || 'تعذر تحميل البلاغات' };
    }
    return { ok: true, reports: Array.isArray(data.reports) ? data.reports : [] };
  } catch {
    return { ok: false, reports: [], error: 'تعذر الاتصال بالسيرفر' };
  }
}

/**
 * Admin side: a fixed question's reports are not needed any more. The server
 * matches on the stored question id, so it also catches a card that used to be
 * split into numbered rows before it was merged.
 */
export async function clearQuestionReports(
  auth: ReportsAuth,
  questionIds: string[]
): Promise<{ ok: boolean; deleted: number }> {
  const ids = questionIds.filter(Boolean);
  if (!hasAuth(auth) || !ids.length) return { ok: false, deleted: 0 };
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'clear_question_reports', ...authBody(auth), questionIds: ids }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false, deleted: 0 };
    return { ok: true, deleted: Number(data.deleted) || 0 };
  } catch {
    return { ok: false, deleted: 0 };
  }
}

/** Marks (or unmarks) reports as looked at. Saved in Supabase, so it survives reloads. */
export async function setQuestionReportsReviewed(
  auth: ReportsAuth,
  reportIds: string[],
  reviewed: boolean
): Promise<{ ok: boolean; updated: number }> {
  const ids = reportIds.filter(Boolean);
  if (!hasAuth(auth) || !ids.length) return { ok: false, updated: 0 };
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'set_report_review',
        ...authBody(auth),
        reportIds: ids,
        reviewed,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false, updated: 0 };
    return { ok: true, updated: Number(data.updated) || 0 };
  } catch {
    return { ok: false, updated: 0 };
  }
}

/**
 * Deletes exactly one report by its stored key. No id matching, so it also
 * works on a merged card and on a report whose stored id is an old sub-row.
 */
export async function deleteQuestionReport(
  auth: ReportsAuth,
  reportId: string
): Promise<{ ok: boolean }> {
  if (!hasAuth(auth) || !reportId) return { ok: false };
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_report', ...authBody(auth), reportId }),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: Boolean(res.ok && data?.ok) };
  } catch {
    return { ok: false };
  }
}
