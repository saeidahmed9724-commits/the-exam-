// Aggregate-only endpoint: how many times each question was answered wrong.
// Reads exam_results.details.wrongQuestions on the server and returns counts only —
// no student rows, names, committees or ids ever leave this function.
import { serviceEnv } from './_lib/adminAuth.js';

const MIN_WRONG = 2; // one student's mistake must not top the list
const TOP_PER_SUBJECT = 15;
const PAGE_SIZE = 1000;
const MAX_PAGES = 20; // hard stop so a slow database can never hang the page

type RawEntry = { question?: any; userAnswer?: string };

type QuestionBucket = {
  id: string;
  text: string;
  type: string;
  options: string[];
  correctAnswer: string;
  wrong: number;
  students: Set<string>;
};

type SubjectBucket = {
  grade: string;
  subject: string;
  wrongTotal: number;
  questions: Map<string, QuestionBucket>;
};

function cleanOptions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((o) => typeof o === 'string')
    .slice(0, 8)
    .map((o) => String(o).slice(0, 600));
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });

  const { url, key } = serviceEnv();
  if (!url || !key) return res.status(503).json({ error: 'stats_unavailable' });

  const subjects = new Map<string, SubjectBucket>();
  let scanned = 0;
  let truncated = false;

  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const params = new URLSearchParams({
        select: 'id,grade,subject,student_id,details->wrongQuestions',
        order: 'created_at.desc',
        limit: String(PAGE_SIZE),
        offset: String(page * PAGE_SIZE),
      });
      const response = await fetch(url + '/rest/v1/exam_results?' + params.toString(), {
        headers: { apikey: key, Authorization: 'Bearer ' + key },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error('results_fetch_failed');
      const rows = (await response.json()) as any[];
      if (!Array.isArray(rows)) throw new Error('results_fetch_failed');
      scanned += rows.length;

      for (const row of rows) {
        const grade = row?.grade == null ? '' : String(row.grade);
        const subject = row?.subject == null ? '' : String(row.subject);
        if (!grade || !subject) continue;
        const entries: RawEntry[] = Array.isArray(row?.wrongQuestions) ? row.wrongQuestions : [];
        if (!entries.length) continue;

        const key2 = grade + '|' + subject;
        let bucket = subjects.get(key2);
        if (!bucket) {
          bucket = { grade, subject, wrongTotal: 0, questions: new Map() };
          subjects.set(key2, bucket);
        }
        const who = row?.student_id ? 's:' + String(row.student_id) : 'r:' + String(row.id || '');

        for (const entry of entries) {
          const question = entry?.question;
          const id = question?.id == null ? '' : String(question.id);
          const type = question?.type == null ? '' : String(question.type);
          const text = question?.text == null ? '' : String(question.text).slice(0, 1200);
          // Only question types a student can answer by tapping.
          if (!id || !text || (type !== 'MCQ' && type !== 'TF')) continue;
          const answer = question?.correctAnswer == null ? '' : String(question.correctAnswer);
          if (!answer) continue;

          let item = bucket.questions.get(id);
          if (!item) {
            item = {
              id,
              text,
              type,
              options: type === 'MCQ' ? cleanOptions(question?.options) : [],
              correctAnswer: answer.slice(0, 600),
              wrong: 0,
              students: new Set<string>(),
            };
            bucket.questions.set(id, item);
          }
          item.wrong += 1;
          item.students.add(who);
          bucket.wrongTotal += 1;
        }
      }

      if (rows.length < PAGE_SIZE) break;
      if (page === MAX_PAGES - 1) truncated = true;
    }
  } catch {
    return res.status(503).json({ error: 'stats_unavailable' });
  }

  const payload = Array.from(subjects.values())
    .map((bucket) => {
      const qualifying = Array.from(bucket.questions.values())
        .filter((q) => q.wrong >= MIN_WRONG)
        .sort((a, b) => b.wrong - a.wrong || b.students.size - a.students.size);
      return {
        grade: bucket.grade,
        subject: bucket.subject,
        wrongTotal: bucket.wrongTotal,
        questionCount: qualifying.length,
        topWrong: qualifying.length ? qualifying[0].wrong : 0,
        questions: qualifying.slice(0, TOP_PER_SUBJECT).map((q) => ({
          id: q.id,
          text: q.text,
          type: q.type,
          options: q.options,
          correctAnswer: q.correctAnswer,
          wrongCount: q.wrong,
          studentCount: q.students.size,
        })),
      };
    })
    .filter((s) => s.questions.length > 0)
    .sort((a, b) => b.wrongTotal - a.wrongTotal);

  return res.status(200).json({
    generatedAt: new Date().toISOString(),
    minWrong: MIN_WRONG,
    scannedResults: scanned,
    truncated,
    subjects: payload,
  });
}
