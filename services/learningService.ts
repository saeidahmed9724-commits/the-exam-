import { ExamAttemptRecord } from '../types';

/**
 * Points, badges and progress for a student's exam attempts.
 * Everything is derived from the attempts already stored on the profile,
 * so there is no second store to keep in sync.
 */
export function pointsForAttempt(a: ExamAttemptRecord): number {
  const pct = Math.max(0, Math.min(100, Math.round(a.percentage || 0)));
  return 10 + Math.round(pct / 10) + (a.isPassed ? 10 : 0);
}

export function totalPoints(attempts: ExamAttemptRecord[]): number {
  return (attempts || []).reduce((sum, a) => sum + pointsForAttempt(a), 0);
}

function sortedOldestFirst(attempts: ExamAttemptRecord[]): ExamAttemptRecord[] {
  return [...(attempts || [])].sort((a, b) =>
    String(a.createdAt).localeCompare(String(b.createdAt))
  );
}

function longestPassStreak(attempts: ExamAttemptRecord[]): number {
  let best = 0;
  let run = 0;
  for (const a of sortedOldestFirst(attempts)) {
    if (a.isPassed) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }
  return best;
}

/** All badges the student has earned so far. */
export function earnedBadges(attempts: ExamAttemptRecord[]): string[] {
  const rows = attempts || [];
  const badges: string[] = [];
  if (rows.length >= 1) badges.push('🌱 أول امتحان');
  if (rows.length >= 5) badges.push('🔥 مثابر');
  if (rows.length >= 10) badges.push('🏆 عشرة امتحانات');
  if (rows.length >= 25) badges.push('🚀 ٢٥ امتحان');
  if (rows.some((a) => a.percentage >= 90)) badges.push('⭐ متفوق');
  if (rows.some((a) => a.percentage >= 100)) badges.push('💯 علامة كاملة');
  if (longestPassStreak(rows) >= 3) badges.push('🎯 ٣ نجاح ورا بعض');
  const subjects = new Set(rows.map((a) => `${a.grade}::${a.subject || a.subjectTitle}`));
  if (subjects.size >= 5) badges.push('🧭 مستكشف المواد');
  return badges;
}

/** Badges unlocked by going from `before` to `after`. */
export function newBadges(before: ExamAttemptRecord[], after: ExamAttemptRecord[]): string[] {
  const had = new Set(earnedBadges(before));
  return earnedBadges(after).filter((b) => !had.has(b));
}

/**
 * Improvement of the latest attempt over the first attempt in the same
 * grade + subject, in percentage points. Null until there are two attempts.
 */
export function improvementForSubject(
  attempts: ExamAttemptRecord[],
  grade?: string | null,
  subject?: string | null
): number | null {
  const rows = sortedOldestFirst(attempts).filter(
    (a) => (!grade || a.grade === grade) && (!subject || String(a.subject) === String(subject))
  );
  if (rows.length < 2) return null;
  const first = rows[0];
  const last = rows[rows.length - 1];
  return Math.round((last.percentage || 0) - (first.percentage || 0));
}

/** Overall improvement: latest attempt vs the very first one. */
export function improvement(attempts: ExamAttemptRecord[]): number | null {
  const rows = sortedOldestFirst(attempts);
  if (rows.length < 2) return null;
  return Math.round((rows[rows.length - 1].percentage || 0) - (rows[0].percentage || 0));
}
