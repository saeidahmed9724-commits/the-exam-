/**
 * «السؤال اللي بلّغت عنه اتعدّل» notices.
 *
 * Push to one student is not possible (the Android app has a single broadcast
 * topic), so the notice waits for the student on the site instead: it is stored
 * in Supabase keyed to the reporter's identity (name + committee), shown on
 * their next visit, and deleted when they dismiss it.
 */

export interface QuestionFixNotice {
  /** The stored row key: what the dismiss works on. */
  noticeId: string;
  questionId: string;
  grade: string;
  subjectTitle: string;
  /** A short quote of the reported question, so the student knows which one. */
  questionQuote: string;
  fixedAt: string;
}

export interface NoticeIdentity {
  name: string;
  committee: string;
}

const GRADE_LABELS: Record<string, string> = {
  '1': 'الصف الأول',
  '2': 'الصف الثاني',
  '3': 'الصف الثالث',
};

export function noticeGradeLabel(grade: string | null | undefined): string {
  return GRADE_LABELS[String(grade || '')] || '';
}

function identityBody(identity: NoticeIdentity): Record<string, unknown> {
  return {
    name: String(identity.name || '').trim(),
    committee: String(identity.committee || '').trim(),
  };
}

/**
 * The student's own notices. Never throws: a failure just means no card today,
 * and the notice stays in the database for the next visit.
 */
export async function fetchQuestionFixNotices(
  identity: NoticeIdentity
): Promise<QuestionFixNotice[]> {
  const body = identityBody(identity);
  if (!body.name || !body.committee) return [];
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'my_question_notices', ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return [];
    const rows = Array.isArray(data.notices) ? data.notices : [];
    return rows
      .filter((row: any) => row && row.noticeId)
      .map((row: any) => ({
        noticeId: String(row.noticeId),
        questionId: String(row.questionId || ''),
        grade: String(row.grade || ''),
        subjectTitle: String(row.subjectTitle || ''),
        questionQuote: String(row.questionQuote || ''),
        fixedAt: String(row.fixedAt || ''),
      }));
  } catch {
    return [];
  }
}

/** Removes the notice for good, so it does not come back on the next visit. */
export async function dismissQuestionFixNotice(
  identity: NoticeIdentity,
  noticeId: string
): Promise<boolean> {
  const body = identityBody(identity);
  if (!body.name || !body.committee || !noticeId) return false;
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'dismiss_question_notice', ...body, noticeId }),
    });
    const data = await res.json().catch(() => ({}));
    return Boolean(res.ok && data?.ok);
  } catch {
    return false;
  }
}
