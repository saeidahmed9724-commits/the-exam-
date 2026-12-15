import { QuizAnswerEntry, QuizItem } from '../types';
import { sanitizePlainText, sanitizeSafeUrl } from '../utils/sanitize';
import { loadAppState, saveAppState, supabaseEnabled } from './supabaseService';

export const QUIZ_ANSWERS_KEY = 'quiz_answers_v1';
const LOCAL_QUIZZES_KEY = 'exam_quiz_answers_v1';

export function normalizeArabicSearch(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآا]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىي]/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function matchesArabicQuery(haystack: string, rawQuery: string): boolean {
  const normQuery = normalizeArabicSearch(rawQuery);
  if (!normQuery) return true;
  const normHaystack = normalizeArabicSearch(haystack);
  const words = normQuery.split(' ').filter(Boolean);
  return words.every((w) => {
    const stripped = w.startsWith('ال') && w.length > 3 ? w.slice(2) : w;
    return normHaystack.includes(w) || normHaystack.includes(stripped);
  });
}

export function loadLocalQuizItems(): QuizItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_QUIZZES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function fetchQuizItems(): Promise<QuizItem[]> {
  if (!supabaseEnabled) return loadLocalQuizItems();
  const remote = await loadAppState<QuizItem[]>(QUIZ_ANSWERS_KEY);
  if (Array.isArray(remote)) {
    try {
      localStorage.setItem(LOCAL_QUIZZES_KEY, JSON.stringify(remote));
    } catch {
      /* ignore */
    }
    return remote;
  }
  return loadLocalQuizItems();
}

export async function saveQuizItems(items: QuizItem[]): Promise<QuizItem[]> {
  const sanitized: QuizItem[] = items.map((quiz) => ({
    ...quiz,
    title: sanitizePlainText(quiz.title, 140),
    subjectTitle: sanitizePlainText(quiz.subjectTitle, 120),
    description: quiz.description ? sanitizePlainText(quiz.description, 400) : undefined,
    externalUrl: quiz.externalUrl ? sanitizeSafeUrl(quiz.externalUrl) : undefined,
    items: (quiz.items || []).map((entry) => ({
      id: entry.id,
      question: sanitizePlainText(entry.question, 1500),
      options: Array.isArray(entry.options)
        ? entry.options.map((o) => sanitizePlainText(o, 400)).filter(Boolean)
        : undefined,
      answer: sanitizePlainText(entry.answer, 1200),
      explanation: entry.explanation ? sanitizePlainText(entry.explanation, 1500) : undefined,
    })),
    updatedAt: quiz.updatedAt || new Date().toISOString(),
  }));

  try {
    localStorage.setItem(LOCAL_QUIZZES_KEY, JSON.stringify(sanitized));
  } catch {
    /* ignore */
  }
  if (supabaseEnabled) {
    await saveAppState(QUIZ_ANSWERS_KEY, sanitized);
  }
  return sanitized;
}

/**
 * Parses bulk Q&A text pasted by Admin, supporting blocks like:
 *   س: ...
 *   ج: ...
 *   ش: ... (optional explanation)
 * Or blank-line-separated blocks.
 */
export function parseQuickQuizText(raw: string): QuizAnswerEntry[] {
  const cleanRaw = raw.replace(/\r/g, '').trim();
  if (!cleanRaw) return [];

  const blocks = cleanRaw
    .split(/\n\s*(?:---+|===+)\s*\n|\n(?=(?:س\s*\d*\s*[:：\-]|Q\s*\d*\s*[:：\-]|السؤال\s*\d*\s*[:：\-]))/i)
    .map((b) => b.trim())
    .filter(Boolean);

  const entries: QuizAnswerEntry[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    let question = '';
    let answer = '';
    let explanation = '';
    let mode: 'q' | 'a' | 'e' = 'q';

    for (const line of lines) {
      if (/^(?:س\s*\d*|السؤال\s*\d*|Q\s*\d*)\s*[:：\-]/i.test(line)) {
        mode = 'q';
        const val = line.replace(/^(?:س\s*\d*|السؤال\s*\d*|Q\s*\d*)\s*[:：\-]\s*/i, '').trim();
        question = question ? `${question}\n${val}` : val;
      } else if (/^(?:ج\s*\d*|الإجابة|الاجابة|الجواب|A\s*\d*|Ans)\s*[:：\-]/i.test(line)) {
        mode = 'a';
        const val = line.replace(/^(?:ج\s*\d*|الإجابة|الاجابة|الجواب|A\s*\d*|Ans)\s*[:：\-]\s*/i, '').trim();
        answer = answer ? `${answer}\n${val}` : val;
      } else if (/^(?:ش|الشرح|توضيح|ملاحظة|Note)\s*[:：\-]/i.test(line)) {
        mode = 'e';
        const val = line.replace(/^(?:ش|الشرح|توضيح|ملاحظة|Note)\s*[:：\-]\s*/i, '').trim();
        explanation = explanation ? `${explanation}\n${val}` : val;
      } else {
        if (mode === 'q') question = question ? `${question}\n${line}` : line;
        else if (mode === 'a') answer = answer ? `${answer}\n${line}` : line;
        else explanation = explanation ? `${explanation}\n${line}` : line;
      }
    }

    // Fallback: if 2+ lines and no explicit "ج:" prefix was written, treat line 1 as Q and rest as A
    if (!answer && lines.length >= 2) {
      question = lines[0].replace(/^\d+[.)\-]\s*/, '').trim();
      answer = lines.slice(1).join('\n').trim();
    }

    if (question && answer) {
      entries.push({
        id: `qa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        question,
        answer,
        explanation: explanation || undefined,
      });
    }
  }

  return entries;
}
