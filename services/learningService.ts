import { ExamAttemptRecord, Question, ExamResult } from '../types';

/** Per-student, device-local question history. Never put other students' errors in public state. */
export interface MistakeEntry {
  id: string;
  question: Question;
  grade: string;
  subject: string;
  wrongCount: number;
  lastWrongAt: string;
  lastAnswer: string;
}
const keyFor = (profileKey: string) => 'exam_mistakes_v1::' + encodeURIComponent(profileKey);
export function getMistakes(profileKey: string): MistakeEntry[] {
  try {
    const rows = JSON.parse(localStorage.getItem(keyFor(profileKey)) || '[]');
    return Array.isArray(rows) ? rows.filter((r) => r && r.question && r.id).slice(0, 350) : [];
  } catch { return []; }
}
export function recordMistakes(profileKey: string, result: ExamResult, grade: string, subject: string): void {
  if (!profileKey) return;
  const map = new Map(getMistakes(profileKey).map((e) => [e.id, e]));
  const now = new Date().toISOString();
  for (const item of result.details.wrongQuestions || []) {
    if (!item.question?.id) continue;
    const key = grade + ':' + (subject || '') + ':' + item.question.id;
    const old = map.get(key);
    map.set(key, {
      id: key, question: item.question, grade, subject,
      wrongCount: (old?.wrongCount || 0) + 1,
      lastWrongAt: now, lastAnswer: item.userAnswer || '',
    });
  }
  try { localStorage.setItem(keyFor(profileKey), JSON.stringify([...map.values()].sort((a,b) => b.lastWrongAt.localeCompare(a.lastWrongAt)).slice(0,350))); } catch { /* storage full */ }
}
export function removeMistake(profileKey: string, id: string): void {
  try { localStorage.setItem(keyFor(profileKey), JSON.stringify(getMistakes(profileKey).filter(e => e.id !== id))); } catch { /* ignore */ }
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
