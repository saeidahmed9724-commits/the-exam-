import { Question, UserAnswer } from '../types';
import { reportClientError } from './resilienceService';

async function postAiWithTimeout<T>(body: unknown, timeoutMs = 13000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (err) {
    reportClientError('ai_request', err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const generateQuickFeedback = async (
  questionText: string,
  correctAnswerText: string,
  wrongAnswerText: string
): Promise<string> => {
  const data = await postAiWithTimeout<{ text?: string }>(
    {
      action: 'feedback',
      questionText: questionText.slice(0, 1800),
      correctAnswerText: correctAnswerText.slice(0, 800),
      wrongAnswerText: wrongAnswerText.slice(0, 800),
    },
    10000
  );

  if (data?.text) return data.text;
  return `الإجابة الصحيحة: ${correctAnswerText}\nليه؟ لأن هذا هو التعريف الصحيح للمفهوم المذكور في السؤال.`;
};

export const gradeEssayQuestions = async (
  questions: Question[],
  answers: UserAnswer[]
): Promise<{ questionId: string; score: number }[]> => {
  const essayWork = questions
    .filter((q) => q.type === 'ESSAY')
    .map((q) => {
      const answer = answers.find((a) => a.questionId === q.id)?.answer || 'لا توجد إجابة';
      return {
        id: q.id,
        question: q.text.slice(0, 1800),
        modelAnswer: (q.modelAnswer || q.correctAnswer || '').slice(0, 2000),
        studentAnswer: answer.slice(0, 2000),
      };
    });

  if (essayWork.length === 0) return [];

  const data = await postAiWithTimeout<{ grades?: { questionId: string; score: number }[] }>(
    { action: 'grade_essays', items: essayWork },
    15000
  );

  if (data?.grades && Array.isArray(data.grades)) {
    return data.grades;
  }

  return essayWork.map((q) => ({
    questionId: q.id,
    score: q.studentAnswer.trim().length > 3 && q.studentAnswer !== 'لا توجد إجابة' ? 8 : 0,
  }));
};
