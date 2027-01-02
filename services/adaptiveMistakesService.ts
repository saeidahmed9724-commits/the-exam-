import {
  AdaptiveMistakeState,
  ExamMode,
  Grade,
  MistakeItemState,
  Question,
  QuestionOutcomeStat,
  StudentProfileData,
  Subject,
  UserAnswer,
} from '../types';
import { supabase, supabaseEnabled } from './supabaseService';

export function getEmptyAdaptiveState(): AdaptiveMistakeState {
  return {
    examCountsBySubject: {},
    items: {},
    questionStats: {},
  };
}

export function getSubjectScopeKey(grade: Grade, subject?: Subject | null): string {
  return `${grade}::${subject || 'GENERAL'}`;
}

export function normalizeAdaptiveState(
  raw?: Partial<AdaptiveMistakeState> | null
): AdaptiveMistakeState {
  if (!raw || typeof raw !== 'object') return getEmptyAdaptiveState();
  return {
    examCountsBySubject:
      raw.examCountsBySubject && typeof raw.examCountsBySubject === 'object'
        ? { ...raw.examCountsBySubject }
        : {},
    items: raw.items && typeof raw.items === 'object' ? { ...raw.items } : {},
    questionStats:
      raw.questionStats && typeof raw.questionStats === 'object'
        ? { ...raw.questionStats }
        : {},
  };
}

export function mergeAdaptiveStates(
  a?: Partial<AdaptiveMistakeState> | null,
  b?: Partial<AdaptiveMistakeState> | null
): AdaptiveMistakeState {
  const sa = normalizeAdaptiveState(a);
  const sb = normalizeAdaptiveState(b);

  const examCountsBySubject: Record<string, number> = { ...sa.examCountsBySubject };
  for (const [k, v] of Object.entries(sb.examCountsBySubject)) {
    examCountsBySubject[k] = Math.max(examCountsBySubject[k] || 0, Number(v) || 0);
  }

  const items: Record<string, MistakeItemState> = { ...sa.items };
  for (const [id, itemB] of Object.entries(sb.items)) {
    const itemA = items[id];
    if (!itemA) {
      items[id] = itemB;
      continue;
    }
    const timeA = new Date(itemA.lastAnsweredAt || 0).getTime();
    const timeB = new Date(itemB.lastAnsweredAt || 0).getTime();
    items[id] = timeB >= timeA ? itemB : itemA;
  }

  const questionStats: Record<string, QuestionOutcomeStat> = { ...sa.questionStats };
  for (const [id, statB] of Object.entries(sb.questionStats)) {
    const statA = questionStats[id];
    if (!statA) {
      questionStats[id] = statB;
      continue;
    }
    const timeA = new Date(statA.lastSeenAt || 0).getTime();
    const timeB = new Date(statB.lastSeenAt || 0).getTime();
    questionStats[id] = {
      ...statA,
      ...(timeB >= timeA ? statB : {}),
      attempts: Math.max(statA.attempts || 0, statB.attempts || 0),
      wrongCount: Math.max(statA.wrongCount || 0, statB.wrongCount || 0),
    };
  }

  return { examCountsBySubject, items, questionStats };
}

function getCooldownForWrongCount(wrongCount: number): number {
  if (wrongCount <= 1) return 1; // eligible on very next exam
  if (wrongCount === 2) return 2; // returns after 2 exams
  if (wrongCount === 3) return 3; // then 3 exams
  return 4; // then 4 exams
}

export function recordExamOutcomesToAdaptiveState(
  prevRaw: AdaptiveMistakeState | null | undefined,
  params: {
    grade: Grade;
    subject?: Subject | null;
    subjectTitle?: string;
    examQuestions: Question[];
    userAnswers: UserAnswer[];
    essayWrongIds?: Set<string>;
  }
): AdaptiveMistakeState {
  const prev = normalizeAdaptiveState(prevRaw);
  const scopeKey = getSubjectScopeKey(params.grade, params.subject);
  const nextExamNumber = (prev.examCountsBySubject[scopeKey] || 0) + 1;
  const now = new Date().toISOString();

  const nextItems: Record<string, MistakeItemState> = { ...prev.items };
  const nextStats: Record<string, QuestionOutcomeStat> = { ...prev.questionStats };

  for (const q of params.examQuestions) {
    let isCorrect = false;
    if (q.type === 'ESSAY') {
      isCorrect = !(params.essayWrongIds?.has(q.id));
    } else {
      const userAns = params.userAnswers.find((a) => a.questionId === q.id)?.answer;
      isCorrect = Boolean(
        userAns && q.correctAnswer && userAns.trim() === q.correctAnswer.trim()
      );
    }

    const prevStat = nextStats[q.id];
    nextStats[q.id] = {
      questionId: q.id,
      grade: params.grade,
      subject: params.subject ?? q.subject ?? prevStat?.subject ?? null,
      subjectTitle: params.subjectTitle || prevStat?.subjectTitle,
      text: q.text || q.context || '',
      attempts: (prevStat?.attempts || 0) + 1,
      wrongCount: (prevStat?.wrongCount || 0) + (isCorrect ? 0 : 1),
      lastSeenAt: now,
    };

    const existing = nextItems[q.id];
    if (!isCorrect) {
      const nextWrongCount = (existing?.wrongCount || 0) + 1;
      const cooldownExams = existing && !existing.mastered
        ? getCooldownForWrongCount(nextWrongCount)
        : 1;
      nextItems[q.id] = {
        questionId: q.id,
        grade: params.grade,
        subject: params.subject ?? q.subject ?? existing?.subject ?? null,
        subjectTitle: params.subjectTitle || existing?.subjectTitle,
        text: q.text || q.context || '',
        type: q.type,
        wrongCount: nextWrongCount,
        consecutiveCorrect: 0,
        mastered: false,
        cooldownExams,
        dueAtExam: nextExamNumber + cooldownExams,
        lastWrongAt: now,
        lastAnsweredAt: now,
      };
    } else if (existing && !existing.mastered) {
      const nextStreak = (existing.consecutiveCorrect || 0) + 1;
      const isNowMastered = nextStreak >= 2;
      nextItems[q.id] = {
        ...existing,
        text: q.text || q.context || '',
        subjectTitle: params.subjectTitle || existing.subjectTitle,
        consecutiveCorrect: nextStreak,
        mastered: isNowMastered,
        dueAtExam: isNowMastered ? existing.dueAtExam : nextExamNumber + 1,
        lastAnsweredAt: now,
        ...(isNowMastered ? { masteredAt: now } : {}),
      };
    }
  }

  return {
    examCountsBySubject: {
      ...prev.examCountsBySubject,
      [scopeKey]: nextExamNumber,
    },
    items: nextItems,
    questionStats: nextStats,
  };
}

function shuffleLocal<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Two rows in the bank can describe the same question — same wording, same
 * choices, same answer — under different ids, which is what a bank imported
 * twice leaves behind. One exam must never serve the same question twice, so
 * the pool is reduced to one row per distinct question before anything is
 * picked. Questions that only share a stem but differ in choices or answer are
 * left alone: they are different questions.
 */
function questionContentKey(q: Question): string {
  const norm = (value: unknown) =>
    String(value ?? '')
      .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const parts =
    Array.isArray(q.parts) && q.parts.length > 0
      ? q.parts
          .map((part) => `${norm(part.text)}::${(part.options || []).map(norm).join('|')}::${norm(part.correctAnswer)}`)
          .join('||')
      : '';
  const stem = norm(q.text || q.context || '');
  if (!stem && !parts) return '';
  return [stem, (q.options || []).map(norm).join('|'), norm(q.correctAnswer), parts].join('§');
}

function dedupeQuestionsByContent(pool: Question[]): Question[] {
  const seen = new Set<string>();
  const out: Question[] = [];
  for (const q of pool) {
    const key = questionContentKey(q);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(q);
  }
  return out;
}

export interface AdaptiveExamBuildResult {
  selectedMcqs: Question[];
  selectedTfs: Question[];
  selectedEssays: Question[];
  dueMistakesIncludedCount: number;
  totalQuestionsCount: number;
}

/**
 * Builds an exam where up to 30% of questions are due personal mistakes
 * and at least 70% are fresh questions (respecting mode quotas & cooldowns).
 */
export function buildAdaptiveExamSelection(params: {
  pool: Question[];
  mode: ExamMode;
  customCount: number;
  isEnglishGrade2: boolean;
  includeEssayQuestions: boolean;
  grade: Grade;
  subject?: Subject | null;
  adaptiveState?: AdaptiveMistakeState | null;
}): AdaptiveExamBuildResult {
  const {
    pool,
    mode,
    customCount,
    isEnglishGrade2,
    includeEssayQuestions,
    grade,
    subject,
    adaptiveState,
  } = params;

  const uniquePool = dedupeQuestionsByContent(pool);
  const allMcqs = uniquePool.filter((q) => q.type === 'MCQ');
  const allTfs = uniquePool.filter((q) => q.type === 'TF');
  const allEssays = uniquePool.filter((q) => q.type === 'ESSAY');

  // «الكل» asks for the whole bank in one attempt: every question the student
  // can see in the subject, each row exactly as it sits in the bank. The
  // quota split and the content dedupe exist to pick a shorter exam, and both
  // silently drop rows here, so the full-bank request skips them.
  if (customCount >= pool.length && pool.length > 0) {
    return {
      selectedMcqs: pool.filter((q) => q.type === 'MCQ'),
      selectedTfs: pool.filter((q) => q.type === 'TF'),
      selectedEssays: pool
        .filter((q) => q.type === 'ESSAY')
        .slice(0, mode === 'FULL' ? (isEnglishGrade2 ? (includeEssayQuestions ? 2 : 0) : allEssays.length) : undefined),
      dueMistakesIncludedCount: 0,
      totalQuestionsCount: pool.length,
    };
  }

  let targetMcq = 0;
  let targetTf = 0;
  let targetEssay = 0;

  if (mode === 'MCQ') {
    targetMcq = Math.min(allMcqs.length, customCount);
  } else if (mode === 'TF') {
    targetTf = Math.min(allTfs.length, customCount);
  } else if (mode === 'FULL') {
    const desiredMcq = Math.ceil(customCount / 2);
    const desiredTf = Math.floor(customCount / 2);
    targetMcq = Math.min(allMcqs.length, Math.max(desiredMcq, customCount - allTfs.length));
    targetTf = Math.min(allTfs.length, Math.max(desiredTf, customCount - targetMcq));
    targetEssay = Math.min(
      allEssays.length,
      isEnglishGrade2 ? (includeEssayQuestions ? 2 : 0) : 5
    );
  } else if (mode === 'TRANSLATION') {
    targetEssay = Math.min(allEssays.length, isEnglishGrade2 ? 2 : customCount);
  }

  const totalTarget = targetMcq + targetTf + targetEssay;
  const maxMistakesAllowed = Math.floor(totalTarget * 0.3);

  const state = normalizeAdaptiveState(adaptiveState);
  const scopeKey = getSubjectScopeKey(grade, subject);
  const upcomingExamNumber = (state.examCountsBySubject[scopeKey] || 0) + 1;

  const isDueMistake = (q: Question): boolean => {
    const item = state.items[q.id];
    if (!item || item.mastered) return false;
    return upcomingExamNumber >= item.dueAtExam;
  };

  const isActiveMistake = (q: Question): boolean => {
    const item = state.items[q.id];
    return Boolean(item && !item.mastered);
  };

  let remainingMistakeBudget = maxMistakesAllowed;

  const pickByType = (
    candidates: Question[],
    quota: number
  ): { picked: Question[]; mistakesUsed: number } => {
    if (quota <= 0 || candidates.length === 0) return { picked: [], mistakesUsed: 0 };

    const due = shuffleLocal(candidates.filter(isDueMistake)).sort((a, b) => {
      const ia = state.items[a.id];
      const ib = state.items[b.id];
      return (ia?.dueAtExam || 0) - (ib?.dueAtExam || 0);
    });

    const chosenDue = due.slice(0, Math.min(quota, remainingMistakeBudget));
    remainingMistakeBudget -= chosenDue.length;

    const chosenIds = new Set(chosenDue.map((q) => q.id));
    const neededFresh = quota - chosenDue.length;

    // Prefer fresh questions not currently in active mistake list, then fallback if needed
    const nonActive = shuffleLocal(
      candidates.filter((q) => !chosenIds.has(q.id) && !isActiveMistake(q))
    );
    const fallbackActive = shuffleLocal(
      candidates.filter((q) => !chosenIds.has(q.id) && isActiveMistake(q))
    );

    const fresh = [...nonActive, ...fallbackActive].slice(0, neededFresh);
    return {
      picked: shuffleLocal([...chosenDue, ...fresh]),
      mistakesUsed: chosenDue.length,
    };
  };

  const mcqRes = pickByType(allMcqs, targetMcq);
  const tfRes = pickByType(allTfs, targetTf);
  const essayRes = pickByType(allEssays, targetEssay);

  return {
    selectedMcqs: mcqRes.picked,
    selectedTfs: tfRes.picked,
    selectedEssays: essayRes.picked,
    dueMistakesIncludedCount: mcqRes.mistakesUsed + tfRes.mistakesUsed + essayRes.mistakesUsed,
    totalQuestionsCount:
      mcqRes.picked.length + tfRes.picked.length + essayRes.picked.length,
  };
}

export function getActiveMistakes(
  state?: AdaptiveMistakeState | null
): MistakeItemState[] {
  const normalized = normalizeAdaptiveState(state);
  return Object.values(normalized.items)
    .filter((m) => !m.mastered)
    .sort((a, b) => {
      if (a.dueAtExam !== b.dueAtExam) return a.dueAtExam - b.dueAtExam;
      return new Date(b.lastWrongAt).getTime() - new Date(a.lastWrongAt).getTime();
    });
}

/**
 * The student's most-missed questions (highest wrong count first).
 * Used by the «الأكثر غلطًا» tab of the mistakes page.
 */
export function getTopMistakes(
  state?: AdaptiveMistakeState | null,
  limit = 10
): MistakeItemState[] {
  return getActiveMistakes(state)
    .slice()
    .sort((a, b) => {
      if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
      return new Date(b.lastWrongAt).getTime() - new Date(a.lastWrongAt).getTime();
    })
    .slice(0, limit);
}

export function getMasteredMistakesCount(state?: AdaptiveMistakeState | null): number {
  const normalized = normalizeAdaptiveState(state);
  return Object.values(normalized.items).filter((m) => m.mastered).length;
}

export function formatRemainingMistakesLabel(count: number): string {
  if (count <= 0) return 'قفلت كل الأسئلة';
  if (count === 1) return 'فاضلك سؤال واحد تقفله';
  if (count === 2) return 'فاضلك سؤالين تقفلهم';
  if (count <= 10) return `فاضلك ${count} أسئلة تقفلهم`;
  return `فاضلك ${count} سؤال تقفلهم`;
}

export interface GlobalQuestionMistakeSummary {
  questionId: string;
  grade: Grade;
  subject?: Subject | null;
  subjectTitle?: string;
  text: string;
  studentsAttempted: number;
  studentsWrong: number;
  totalAttempts: number;
  totalWrong: number;
  errorRatePct: number;
  isProblematicQuestion: boolean;
  wrongStudents: {
    profileKey: string;
    name: string;
    committee: string;
    wrongCount: number;
    mastered: boolean;
  }[];
}

export function computeGlobalQuestionMistakeAnalytics(
  profilesByKey: Record<string, StudentProfileData>
): GlobalQuestionMistakeSummary[] {
  const map = new Map<
    string,
    {
      questionId: string;
      grade: Grade;
      subject?: Subject | null;
      subjectTitle?: string;
      text: string;
      attemptedKeys: Set<string>;
      wrongKeys: Set<string>;
      totalAttempts: number;
      totalWrong: number;
      wrongStudents: {
        profileKey: string;
        name: string;
        committee: string;
        wrongCount: number;
        mastered: boolean;
      }[];
    }
  >();

  for (const profile of Object.values(profilesByKey)) {
    const adaptive = profile.adaptiveMistakes;
    if (!adaptive) continue;

    const stats = adaptive.questionStats || {};
    const items = adaptive.items || {};

    for (const stat of Object.values(stats)) {
      if (!stat || !stat.questionId) continue;
      let entry = map.get(stat.questionId);
      if (!entry) {
        entry = {
          questionId: stat.questionId,
          grade: stat.grade,
          subject: stat.subject,
          subjectTitle: stat.subjectTitle,
          text: stat.text,
          attemptedKeys: new Set(),
          wrongKeys: new Set(),
          totalAttempts: 0,
          totalWrong: 0,
          wrongStudents: [],
        };
        map.set(stat.questionId, entry);
      }
      entry.attemptedKeys.add(profile.key);
      entry.totalAttempts += stat.attempts || 0;
      if ((stat.wrongCount || 0) > 0) {
        entry.wrongKeys.add(profile.key);
        entry.totalWrong += stat.wrongCount || 0;
        const item = items[stat.questionId];
        entry.wrongStudents.push({
          profileKey: profile.key,
          name: profile.name,
          committee: profile.committee,
          wrongCount: stat.wrongCount || 0,
          mastered: Boolean(item?.mastered),
        });
      }
    }

    // Also include any mistake item not in questionStats
    for (const item of Object.values(items)) {
      if (!item || !item.questionId) continue;
      let entry = map.get(item.questionId);
      if (!entry) {
        entry = {
          questionId: item.questionId,
          grade: item.grade,
          subject: item.subject,
          subjectTitle: item.subjectTitle,
          text: item.text,
          attemptedKeys: new Set(),
          wrongKeys: new Set(),
          totalAttempts: 0,
          totalWrong: 0,
          wrongStudents: [],
        };
        map.set(item.questionId, entry);
      }
      entry.attemptedKeys.add(profile.key);
      if (!entry.wrongKeys.has(profile.key)) {
        entry.wrongKeys.add(profile.key);
        entry.totalWrong += item.wrongCount || 1;
        entry.wrongStudents.push({
          profileKey: profile.key,
          name: profile.name,
          committee: profile.committee,
          wrongCount: item.wrongCount || 1,
          mastered: Boolean(item.mastered),
        });
      }
    }
  }

  return Array.from(map.values())
    .filter((e) => e.wrongKeys.size > 0)
    .map((e) => {
      const studentsAttempted = Math.max(e.attemptedKeys.size, e.wrongKeys.size);
      const studentsWrong = e.wrongKeys.size;
      const errorRatePct = Math.round((studentsWrong / Math.max(1, studentsAttempted)) * 100);
      return {
        questionId: e.questionId,
        grade: e.grade,
        subject: e.subject,
        subjectTitle: e.subjectTitle,
        text: e.text,
        studentsAttempted,
        studentsWrong,
        totalAttempts: Math.max(e.totalAttempts, e.totalWrong),
        totalWrong: e.totalWrong,
        errorRatePct,
        isProblematicQuestion: errorRatePct >= 70 && studentsAttempted >= 2,
        wrongStudents: e.wrongStudents.sort((a, b) => b.wrongCount - a.wrongCount),
      };
    })
    .sort((a, b) => {
      if (a.isProblematicQuestion !== b.isProblematicQuestion) {
        return a.isProblematicQuestion ? -1 : 1;
      }
      if (b.studentsWrong !== a.studentsWrong) return b.studentsWrong - a.studentsWrong;
      return b.errorRatePct - a.errorRatePct;
    });
}

export interface PublicSubjectMistakeItem {
  questionId: string;
  text: string;
  type: Question['type'];
  options?: string[];
  correctAnswer?: string;
  studentsWrong: number;
  studentsAttempted: number;
  totalWrong: number;
  errorRatePct: number;
}

/**
 * Loads anonymized, site-wide most-missed questions for a specific subject,
 * sorted from highest error count to lowest so any student can review them.
 */
export async function fetchPublicSubjectTopMistakes(
  grade: Grade,
  subject: Subject | null,
  subjectPool: Question[]
): Promise<PublicSubjectMistakeItem[]> {
  const poolById = new Map<string, Question>();
  subjectPool.forEach((q) => poolById.set(q.id, q));

  const profilesByKey: Record<string, StudentProfileData> = {};

  try {
    const localRaw = localStorage.getItem('exam_student_profile_v1');
    if (localRaw) {
      const parsed = JSON.parse(localRaw) as StudentProfileData;
      if (parsed && parsed.key) profilesByKey[parsed.key] = parsed;
    }
  } catch {
    /* ignore */
  }

  if (supabaseEnabled && supabase) {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('key, value')
        .like('key', 'student_profile::%');
      if (!error && Array.isArray(data)) {
        data.forEach((row: any) => {
          const val = row?.value as StudentProfileData | null;
          if (val && val.adaptiveMistakes) {
            const key = val.key || String(row.key).replace('student_profile::', '');
            profilesByKey[key] = val;
          }
        });
      }
    } catch (e) {
      console.warn('Public subject mistakes load failed', e);
    }
  }

  const allAggregated = computeGlobalQuestionMistakeAnalytics(profilesByKey);

  return allAggregated
    .filter((item) => {
      if (poolById.has(item.questionId)) return true;
      if (item.grade !== grade) return false;
      if (subject && item.subject !== subject) return false;
      return !subject;
    })
    .map((item) => {
      const q = poolById.get(item.questionId);
      return {
        questionId: item.questionId,
        text: q?.text || item.text,
        type: q?.type || 'MCQ',
        options: q?.options,
        correctAnswer: q?.correctAnswer,
        studentsWrong: item.studentsWrong,
        studentsAttempted: item.studentsAttempted,
        totalWrong: item.totalWrong,
        errorRatePct: item.errorRatePct,
      };
    })
    .sort((a, b) => {
      if (b.totalWrong !== a.totalWrong) return b.totalWrong - a.totalWrong;
      if (b.studentsWrong !== a.studentsWrong) return b.studentsWrong - a.studentsWrong;
      return b.errorRatePct - a.errorRatePct;
    });
}
