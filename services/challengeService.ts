import {
  ChallengeDifficulty,
  ChallengeHistoryEntry,
  ChallengeInvitation,
  ChallengeLeaderboardRow,
  ChallengeParticipant,
  ChallengeRoom,
  ChallengeStanding,
  Grade,
  Question,
  Subject,
} from '../types';
import { hasOrderDependentOptions } from '../utils/questionOptions';
import {
  getSupabaseCredentials,
  loadAppState,
  saveAppState,
  supabase,
  supabaseEnabled,
} from './supabaseService';
import { buildProfileKey } from './profileService';
import { gradeEssayQuestions } from './geminiService';
import { StudentIdentity } from './registrationService';

const ROOM_PREFIX = 'challenge_room::';
const INVITE_PREFIX = 'challenge_invite::';
const LEADERBOARD_KEY = 'challenge_leaderboard_v1';
const LOCAL_HISTORY_KEY = 'exam_challenge_history_v1';
const ACTIVE_SESSION_KEY = 'exam_active_challenge_session_v1';
const ROOM_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const COUNTDOWN_DURATION_MS = 5000;
/** A lobby whose every player has been silent this long is treated as empty. */
const ABANDON_MS = 15 * 60 * 1000;

/**
 * Distinct join failures, so the screen can show the right message and the
 * right next button instead of one generic «حصل خطأ».
 */
export type ChallengeJoinErrorCode =
  | 'invalid_code'
  | 'not_found'
  | 'closed'
  | 'started'
  | 'full'
  | 'kicked'
  | 'duplicate'
  | 'rate_limited'
  | 'network';

export const CHALLENGE_JOIN_ERRORS: Record<ChallengeJoinErrorCode, { title: string; body: string }> = {
  invalid_code: {
    title: 'الكود مش مظبوط',
    body: 'كود الغرفة 6 أرقام. راجع الكود اللي وصلك وجرّب تاني.',
  },
  not_found: {
    title: 'الغرفة مش موجودة',
    body: 'مفيش غرفة بالكود ده. اتأكد من الكود، أو اطلب من صاحبك يبعتلك رابط الدعوة تاني.',
  },
  closed: {
    title: 'الغرفة اتقفلت',
    body: 'الغرفة دي خلصت أو اتقفلت لأن كل اللاعبين خرجوا. اعمل غرفة جديدة وابعت الرابط لأصحابك.',
  },
  started: {
    title: 'التحدي بدأ بالفعل',
    body: 'الغرفة دي بدأت ومينفعش تنضم في نص التحدي. اعمل غرفة جديدة أو استنى الجولة اللي بعدها.',
  },
  full: {
    title: 'الغرفة كاملة',
    body: 'الغرفة وصلت لأقصى عدد لاعبين. اعمل غرفة جديدة وابعت الرابط.',
  },
  kicked: {
    title: 'تم استبعادك',
    body: 'الهوست استبعدك من الغرفة دي، مينفعش ترجع لنفس الغرفة.',
  },
  duplicate: {
    title: 'انت في الغرفة بالفعل',
    body: 'نفس الاسم داخل الغرفة من جهاز تاني. كمّل من الجهاز الأول أو غيّر اسمك.',
  },
  rate_limited: {
    title: 'محاولات كتير',
    body: 'جرّبت أكواد كتير في وقت قصير. استنى دقيقة وجرّب تاني.',
  },
  network: {
    title: 'النت قطع',
    body: 'مش قادر أوصل للسيرفر دلوقتي. اتأكد من النت وجرّب تاني.',
  },
};

let serverClockOffsetMs = 0;
let clockSyncedOnce = false;

export async function syncServerClockOffset(): Promise<number> {
  if (!supabaseEnabled) return serverClockOffsetMs;
  const creds = getSupabaseCredentials();
  if (!creds) return serverClockOffsetMs;
  try {
    const t0 = Date.now();
    const res = await fetch(`${creds.url}/rest/v1/`, {
      method: 'HEAD',
      headers: { apikey: creds.anonKey },
    });
    const t1 = Date.now();
    const dateHdr = res.headers.get('date');
    if (dateHdr) {
      const serverMs = new Date(dateHdr).getTime();
      if (!Number.isNaN(serverMs)) {
        const midpoint = Math.round((t0 + t1) / 2);
        serverClockOffsetMs = serverMs - midpoint;
        clockSyncedOnce = true;
      }
    }
  } catch {
    // keep local offset if unreachable
  }
  return serverClockOffsetMs;
}

export function getSyncedNowMs(): number {
  if (!clockSyncedOnce && supabaseEnabled) {
    void syncServerClockOffset();
  }
  return Date.now() + serverClockOffsetMs;
}

// ---------- Deterministic Per-User Shuffling ----------
function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  const rand = mulberry32(hashSeed(seedStr));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Each player's own paper: the same pool, a different order, and a few
 * different questions — overlapping but not identical, as he asked.
 */
export function getPlayerPaper(room: ChallengeRoom, profileKey: string): Question[] {
  const pool = room.questionsSnapshot || [];
  const count = Math.min(room.questionCount || pool.length, pool.length);
  if (count >= pool.length) return seededShuffle(pool, `${room.code}:${room.round}:${profileKey}`);
  return seededShuffle(pool, `${room.code}:${room.round}:${profileKey}`).slice(0, count);
}

/**
 * Randomizes MCQ option display order uniquely for each participant while preserving
 * the mapped canonical option index so grading stays 100% consistent and cheat-resistant.
 */
export function buildUserDisplayOptions(
  question: Question,
  userProfileKey: string,
  roomCode: string,
  round: number
): { label: string; originalIndex: number }[] {
  if (!question.options || question.options.length === 0) return [];
  const indexed = question.options.map((label, originalIndex) => ({ label, originalIndex }));
  if (hasOrderDependentOptions(question.options)) return indexed;
  return seededShuffle(indexed, `${roomCode}:${round}:${question.id}:${userProfileKey}`);
}

// ---------- Question Selection ----------
export function pickChallengeQuestions(params: {
  allQuestions: Record<Grade, Question[]>;
  grade: Grade;
  subjectId: Subject | 'ALL';
  lessonFilter: 'ALL' | 'IMPORTANT';
  difficulty: ChallengeDifficulty;
  count: number;
}): Question[] {
  const gradePool = params.allQuestions[params.grade] || [];
  let pool = gradePool.filter((q) => {
    if (params.subjectId !== 'ALL') {
      if (params.grade === '2' && params.subjectId === 'FINANCIAL_MANAGEMENT') {
        const matchFm = q.subject === 'FINANCIAL_MANAGEMENT' || (!q.subject && !q.id.startsWith('g1'));
        if (!matchFm) return false;
      } else if (q.subject !== params.subjectId) {
        return false;
      }
    }
    if (params.lessonFilter === 'IMPORTANT' && !q.isImportant) return false;
    // Multi-statement questions have per-statement choices; the challenge card
    // only renders a flat option list, so keep them out of challenges.
    if (Array.isArray(q.parts) && q.parts.length > 0) return false;
    return true;
  });

  // Enforce objective questions (MCQ / TF) in competitive challenges so scoring & standings resolve instantly without AI delay
  const objective = pool.filter((q) => q.type === 'MCQ' || q.type === 'TF');
  if (objective.length > 0) {
    pool = objective;
  }

  let ordered: Question[];
  if (params.difficulty === 'easy') {
    const tf = seededShuffle(pool.filter((q) => q.type === 'TF'), `e:${Date.now()}`);
    const rest = seededShuffle(pool.filter((q) => q.type !== 'TF'), `e2:${Date.now()}`);
    ordered = [...tf, ...rest];
  } else if (params.difficulty === 'hard') {
    const hard = seededShuffle(
      pool.filter((q) => q.isImportant || q.type === 'MCQ'),
      `h:${Date.now()}`
    );
    const rest = seededShuffle(
      pool.filter((q) => !(q.isImportant || q.type === 'MCQ')),
      `h2:${Date.now()}`
    );
    ordered = [...hard, ...rest];
  } else {
    ordered = seededShuffle(pool, `m:${Date.now()}`);
  }

  return ordered.slice(0, Math.min(params.count, ordered.length));
}

// ---------- Room Persistence & Local Fallback ----------
function saveLocalRoom(room: ChallengeRoom): void {
  try {
    localStorage.setItem(`${ROOM_PREFIX}${room.code}`, JSON.stringify(room));
  } catch {
    /* ignore */
  }
}

function loadLocalRoom(code: string): ChallengeRoom | null {
  try {
    const raw = localStorage.getItem(`${ROOM_PREFIX}${code}`);
    return raw ? (JSON.parse(raw) as ChallengeRoom) : null;
  } catch {
    return null;
  }
}

const sweptRoomCodes = new Set<string>();

/** True when nobody is left in a room that has not started yet. */
export function isRoomAbandoned(room: ChallengeRoom, nowMs: number): boolean {
  if (room.status !== 'LOBBY') return false;
  if (room.participants.length === 0) return true;
  return room.participants.every((p) => (p.lastHeartbeatMs || 0) < nowMs - ABANDON_MS);
}

export async function fetchChallengeRoom(code: string): Promise<ChallengeRoom | null> {
  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode)) return null;
  if (supabaseEnabled) {
    const remote = await loadAppState<ChallengeRoom | null>(`${ROOM_PREFIX}${cleanCode}`);
    if (remote && remote.code === cleanCode) {
      // An empty lobby (everyone closed the app and never came back) closes
      // itself the next time anyone looks at it, so old rooms stop piling up.
      if (!sweptRoomCodes.has(cleanCode) && isRoomAbandoned(remote, getSyncedNowMs())) {
        sweptRoomCodes.add(cleanCode);
        const closed: ChallengeRoom = { ...remote, status: 'CLOSED' };
        saveLocalRoom(closed);
        await saveAppState(`${ROOM_PREFIX}${cleanCode}`, closed);
        return closed;
      }
      saveLocalRoom(remote);
      return remote;
    }
  }
  return loadLocalRoom(cleanCode);
}

export async function persistChallengeRoom(room: ChallengeRoom): Promise<void> {
  saveLocalRoom(room);
  if (supabaseEnabled) {
    await saveAppState(`${ROOM_PREFIX}${room.code}`, room);
  }
}

function generateSixDigitCode(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

const recentJoinAttempts: number[] = [];

// ---------- Active Session (Refresh & Reconnect Recovery) ----------
export interface ActiveChallengeSession {
  code: string;
  round: number;
  profileKey: string;
  answers: Record<string, string>; // questionId -> canonical answer ('0', '1', 'true', 'false', text)
  updatedAt: number;
}

export function saveActiveChallengeSession(session: ActiveChallengeSession): void {
  try {
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
  } catch {
    /* ignore */
  }
}

export function loadActiveChallengeSession(): ActiveChallengeSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    return raw ? (JSON.parse(raw) as ActiveChallengeSession) : null;
  } catch {
    return null;
  }
}

export function clearActiveChallengeSession(): void {
  try {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

// ---------- Room Operations ----------
export async function createChallengeRoom(params: {
  hostIdentity: StudentIdentity;
  maxPlayers: 2 | 3 | 4;
  grade: Grade;
  gradeTitle: string;
  subjectId: Subject | 'ALL';
  subjectTitle: string;
  lessonFilter: 'ALL' | 'IMPORTANT';
  difficulty: ChallengeDifficulty;
  questionCount: number;
  durationMinutes: number;
  /** Fixed seconds per question; every player shares this clock. */
  questionSeconds?: number;
  allQuestions: Record<Grade, Question[]>;
}): Promise<{ room?: ChallengeRoom; error?: string }> {
  await syncServerClockOffset();
  const questions = pickChallengeQuestions({
    allQuestions: params.allQuestions,
    grade: params.grade,
    subjectId: params.subjectId,
    lessonFilter: params.lessonFilter,
    difficulty: params.difficulty,
    // A few extra questions ride along so each player's paper can differ a
    // little while still overlapping.
    count: params.questionCount + 4,
  });

  if (questions.length < 2) {
    return {
      error: 'لا توجد أسئلة كافية لهذه المادة/الصف لإنشاء تحدي (الحد الأدنى سؤالان).',
    };
  }

  // Generate unique 6-digit code
  let code = generateSixDigitCode();
  for (let i = 0; i < 4; i++) {
    const existing = await fetchChallengeRoom(code);
    if (!existing || existing.status === 'CLOSED') break;
    code = generateSixDigitCode();
  }

  const now = getSyncedNowMs();
  const hostKey = buildProfileKey(params.hostIdentity.name, params.hostIdentity.committee);

  const hostParticipant: ChallengeParticipant = {
    profileKey: hostKey,
    name: params.hostIdentity.name,
    committee: params.hostIdentity.committee,
    isHost: true,
    isOnline: true,
    phase: 'WAITING',
    answeredCount: 0,
    score: null,
    maxScore: null,
    durationSeconds: null,
    finishedAtMs: null,
    joinedAtMs: now,
    lastHeartbeatMs: now,
  };

  const room: ChallengeRoom = {
    code,
    round: 1,
    hostKey,
    status: 'LOBBY',
    maxPlayers: params.maxPlayers,
    grade: params.grade,
    gradeTitle: params.gradeTitle,
    subjectId: params.subjectId,
    subjectTitle: params.subjectTitle,
    lessonFilter: params.lessonFilter,
    difficulty: params.difficulty,
    questionCount: Math.min(params.questionCount, questions.length),
    durationSeconds: Math.max(60, Math.round(params.durationMinutes * 60)),
    questionSeconds: Math.max(10, Math.round(params.questionSeconds ?? 30)),
    questionStartAtMs: null,
    questionIds: questions.map((q) => q.id),
    questionsSnapshot: questions,
    createdAtMs: now,
    expiresAtMs: now + ROOM_TTL_MS,
    countdownStartAtMs: null,
    startedAtMs: null,
    endsAtMs: null,
    participants: [hostParticipant],
    kickedKeys: [],
  };

  await persistChallengeRoom(room);
  saveActiveChallengeSession({
    code: room.code,
    round: room.round,
    profileKey: hostKey,
    answers: {},
    updatedAt: now,
  });
  return { room };
}

export async function joinChallengeRoom(params: {
  code: string;
  identity: StudentIdentity;
}): Promise<{ room?: ChallengeRoom; error?: string; errorCode?: ChallengeJoinErrorCode }> {
  // Client-side join attempt guard (prevents rapid code brute-forcing in browser; DB RPC enforces server-side)
  const nowAttempt = Date.now();
  while (recentJoinAttempts.length > 0 && nowAttempt - recentJoinAttempts[0] > 60_000) {
    recentJoinAttempts.shift();
  }
  if (recentJoinAttempts.length >= 12) {
    return {
      error: 'تم تجاوز الحد المسموح لمحاولات إدخال الكود. انتظر دقيقة وحاول مجدداً.',
      errorCode: 'rate_limited',
    };
  }
  recentJoinAttempts.push(nowAttempt);

  await syncServerClockOffset();
  const cleanCode = params.code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return { error: 'أدخل كود غرفة مكون من 6 أرقام.', errorCode: 'invalid_code' };
  }

  const room = await fetchChallengeRoom(cleanCode);
  const now = getSyncedNowMs();
  if (!room) {
    return { error: 'كود الغرفة غير موجود.', errorCode: 'not_found' };
  }
  if (room.status === 'CLOSED' || now > room.expiresAtMs) {
    return {
      error: 'كود التحدي منتهي الصلاحية أو تم إغلاق الغرفة.',
      errorCode: 'closed',
    };
  }

  const myKey = buildProfileKey(params.identity.name, params.identity.committee);
  if (room.kickedKeys.includes(myKey)) {
    return {
      error: 'تم استبعادك من هذه الغرفة ولا يمكنك الانضمام مجدداً.',
      errorCode: 'kicked',
    };
  }

  const existingPlayer = room.participants.find((p) => p.profileKey === myKey);
  if (existingPlayer) {
    // Allow automatic reconnect ONLY if match is ongoing and local session exists OR reconnect safely
    if (room.status === 'PLAYING' || room.status === 'COUNTDOWN') {
      const updated: ChallengeRoom = {
        ...room,
        participants: room.participants.map((p) =>
          p.profileKey === myKey ? { ...p, isOnline: true, lastHeartbeatMs: now } : p
        ),
      };
      await persistChallengeRoom(updated);
      return { room: updated };
    }
    return {
      error: 'لا يمكن دخول نفس الحساب مرتين في نفس الغرفة.',
      errorCode: 'duplicate',
    };
  }

  if (room.status !== 'LOBBY') {
    return {
      error: 'التحدي قد بدأ بالفعل، لا يمكن الانضمام بعد البداية.',
      errorCode: 'started',
    };
  }

  if (room.participants.length >= room.maxPlayers) {
    return {
      error: `الغرفة ممتلئة بالفعل (الحد الأقصى ${room.maxPlayers} طلاب).`,
      errorCode: 'full',
    };
  }

  const newcomer: ChallengeParticipant = {
    profileKey: myKey,
    name: params.identity.name,
    committee: params.identity.committee,
    isHost: false,
    isOnline: true,
    phase: 'WAITING',
    answeredCount: 0,
    score: null,
    maxScore: null,
    durationSeconds: null,
    finishedAtMs: null,
    joinedAtMs: now,
    lastHeartbeatMs: now,
  };

  const updated: ChallengeRoom = {
    ...room,
    participants: [...room.participants, newcomer],
  };

  await persistChallengeRoom(updated);
  saveActiveChallengeSession({
    code: updated.code,
    round: updated.round,
    profileKey: myKey,
    answers: {},
    updatedAt: now,
  });
  return { room: updated };
}

/**
 * Set this player's ready state explicitly (idempotent) and confirm it stuck.
 * Two players tapping «مستعد» at the same moment used to lose one write
 * (fetch -> edit -> persist is not atomic), which left the host's tap reading
 * as Waiting and needed a second tap. Re-read after writing and retry.
 */
export async function setParticipantReady(
  code: string,
  profileKey: string,
  ready: boolean
): Promise<ChallengeRoom | null> {
  const wanted = ready ? 'READY' : 'WAITING';
  // Ready is sticky: another player's write carries a whole-room snapshot that
  // may predate ours, which used to wipe our READY (host then saw "everyone
  // ready" locally while the server still had someone Waiting). Remember every
  // READY we have seen, and rewrite the room until it sticks.
  const knownReady = new Set<string>();

  for (let attempt = 0; attempt < 4; attempt++) {
    const room = await fetchChallengeRoom(code);
    if (!room) return null;
    if (room.status !== 'LOBBY') return room;
    room.participants.forEach((p) => {
      if (p.phase === 'READY') knownReady.add(p.profileKey);
    });

    const now = getSyncedNowMs();
    const updated: ChallengeRoom = {
      ...room,
      participants: room.participants.map((p) =>
        p.profileKey === profileKey
          ? {
              ...p,
              phase: wanted as ChallengeParticipant['phase'],
              isOnline: true,
              lastHeartbeatMs: now,
            }
          : {
              ...p,
              phase: (knownReady.has(p.profileKey)
                ? 'READY'
                : p.phase) as ChallengeParticipant['phase'],
            }
      ),
    };
    await persistChallengeRoom(updated);

    const after = await fetchChallengeRoom(code);
    if (!after) return updated;
    const mine = after.participants.find((p) => p.profileKey === profileKey);
    const lostOther = [...knownReady].some(
      (k) =>
        k !== profileKey &&
        after.participants.find((p) => p.profileKey === k)?.phase !== 'READY'
    );
    if (mine && mine.phase === wanted && !lostOther) return after;
  }
  return await fetchChallengeRoom(code);
}

/**
 * Keeps this player's seat alive. A room whose seats all go quiet is treated as
 * empty and closes itself (see isRoomAbandoned), so an idle-but-open room stays
 * open and an abandoned one does not.
 */
export async function heartbeatParticipant(
  code: string,
  profileKey: string
): Promise<ChallengeRoom | null> {
  const room = await fetchChallengeRoom(code);
  if (!room) return null;
  if (room.status === 'CLOSED' || room.status === 'FINISHED') return room;
  const me = room.participants.find((p) => p.profileKey === profileKey);
  if (!me) return room;
  const now = getSyncedNowMs();
  if (now - (me.lastHeartbeatMs || 0) < 5000) return room;
  const updated: ChallengeRoom = {
    ...room,
    participants: room.participants.map((p) =>
      p.profileKey === profileKey ? { ...p, isOnline: true, lastHeartbeatMs: now } : p
    ),
  };
  await persistChallengeRoom(updated);
  return updated;
}

/** Is the server reachable right now? Drives the «انقطع الاتصال» banner. */
export async function probeServerConnection(): Promise<boolean> {
  if (!supabaseEnabled) return true;
  const creds = getSupabaseCredentials();
  if (!creds) return true;
  try {
    const res = await fetch(`${creds.url}/rest/v1/app_state?select=key&limit=1`, {
      headers: { apikey: creds.anonKey, Authorization: `Bearer ${creds.anonKey}` },
      cache: 'no-store',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function toggleParticipantReady(
  code: string,
  profileKey: string
): Promise<ChallengeRoom | null> {
  const room = await fetchChallengeRoom(code);
  if (!room || room.status !== 'LOBBY') return room;

  const updated: ChallengeRoom = {
    ...room,
    participants: room.participants.map((p) =>
      p.profileKey === profileKey
        ? {
            ...p,
            phase: p.phase === 'READY' ? 'WAITING' : 'READY',
            isOnline: true,
            lastHeartbeatMs: getSyncedNowMs(),
          }
        : p
    ),
  };
  await persistChallengeRoom(updated);
  return updated;
}

export async function kickChallengeParticipant(
  code: string,
  hostKey: string,
  targetKey: string
): Promise<ChallengeRoom | null> {
  const room = await fetchChallengeRoom(code);
  if (!room || room.status !== 'LOBBY' || room.hostKey !== hostKey || targetKey === hostKey) {
    return room;
  }

  const updated: ChallengeRoom = {
    ...room,
    kickedKeys: Array.from(new Set([...room.kickedKeys, targetKey])),
    participants: room.participants.filter((p) => p.profileKey !== targetKey),
  };
  await persistChallengeRoom(updated);
  return updated;
}

export async function startChallengeCountdown(
  code: string,
  hostKey: string
): Promise<{ room?: ChallengeRoom; error?: string }> {
  await syncServerClockOffset();
  const room = await fetchChallengeRoom(code);
  if (!room) return { error: 'الغرفة غير موجودة.' };
  if (room.hostKey !== hostKey) return { error: 'الهوست فقط يقدر يبدأ التحدي.' };
  if (room.status !== 'LOBBY') return { error: 'التحدي بدأ بالفعل.' };
  if (room.participants.length < 2) {
    return { error: 'يجب وجود مشاركين (2 على الأقل) لبدء التحدي.' };
  }

  const allReady = room.participants.every((p) => p.phase === 'READY');
  if (!allReady) {
    return { error: 'يجب أن يضغط جميع المشاركين على زر "مستعد" أولاً.' };
  }

  const now = getSyncedNowMs();
  const startedAtMs = now + COUNTDOWN_DURATION_MS;
  const questionSeconds = Math.max(10, Math.round(room.questionSeconds || 30));
  const endsAtMs = startedAtMs + questionSeconds * 1000 * Math.max(1, room.questionsSnapshot.length);

  const updated: ChallengeRoom = {
    ...room,
    status: 'COUNTDOWN',
    countdownStartAtMs: now,
    startedAtMs,
    endsAtMs,
    questionSeconds,
    questionStartAtMs: startedAtMs,
    participants: room.participants.map((p) => ({
      ...p,
      phase: 'PLAYING',
      answeredCount: 0,
      score: null,
      maxScore: null,
      durationSeconds: null,
      finishedAtMs: null,
    })),
  };
  await persistChallengeRoom(updated);
  return { room: updated };
}

export async function promoteRoomIfCountdownElapsed(
  room: ChallengeRoom
): Promise<ChallengeRoom> {
  const now = getSyncedNowMs();
  if (room.status === 'COUNTDOWN' && room.startedAtMs && now >= room.startedAtMs) {
    const updated: ChallengeRoom = { ...room, status: 'PLAYING' };
    await persistChallengeRoom(updated);
    return updated;
  }
  if (room.status === 'PLAYING' && room.endsAtMs && now >= room.endsAtMs) {
    // Time expired — mark remaining unfinished as finished (auto-submit handled by clients)
    const anyStillPlaying = room.participants.some((p) => p.phase === 'PLAYING');
    if (!anyStillPlaying) {
      const updated: ChallengeRoom = { ...room, status: 'FINISHED' };
      await persistChallengeRoom(updated);
      return updated;
    }
  }
  return room;
}

export async function updateParticipantProgress(
  code: string,
  profileKey: string,
  answeredCount: number
): Promise<ChallengeRoom | null> {
  const room = await fetchChallengeRoom(code);
  if (!room || (room.status !== 'PLAYING' && room.status !== 'COUNTDOWN')) return room;
  const now = getSyncedNowMs();
  const updated: ChallengeRoom = {
    ...room,
    participants: room.participants.map((p) =>
      p.profileKey === profileKey
        ? { ...p, answeredCount, isOnline: true, lastHeartbeatMs: now }
        : p
    ),
  };
  await persistChallengeRoom(updated);
  return updated;
}

/**
 * The shared question clock. Every player reads the same numbers, so nobody
 * runs ahead: question i is open from questionStartAtMs + i * questionSeconds.
 */
export function getChallengeQuestionClock(
  room: ChallengeRoom,
  nowMs: number
): { index: number; total: number; remainingMs: number; perQuestionMs: number; finished: boolean } {
  const total = Math.max(1, room.questionsSnapshot.length);
  const perQuestionMs = Math.max(10, Math.round(room.questionSeconds || 30)) * 1000;
  const start = room.questionStartAtMs ?? room.startedAtMs ?? nowMs;
  const elapsed = Math.max(0, nowMs - start);
  const rawIndex = Math.floor(elapsed / perQuestionMs);
  const finished = rawIndex >= total;
  const index = Math.min(rawIndex, total - 1);
  const remainingMs = finished ? 0 : Math.max(0, perQuestionMs - (elapsed - index * perQuestionMs));
  return { index, total, remainingMs, perQuestionMs, finished };
}

/** Publish this player's answers so the end screen can compare everyone. */
export async function publishParticipantAnswers(
  code: string,
  profileKey: string,
  answers: Record<string, string>
): Promise<ChallengeRoom | null> {
  const room = await fetchChallengeRoom(code);
  if (!room) return null;
  const now = getSyncedNowMs();
  const updated: ChallengeRoom = {
    ...room,
    participants: room.participants.map((p) =>
      p.profileKey === profileKey
        ? { ...p, answers: { ...answers }, isOnline: true, lastHeartbeatMs: now }
        : p
    ),
  };
  await persistChallengeRoom(updated);
  return updated;
}

export async function gradeAndSubmitChallengeAttempt(params: {
  code: string;
  profileKey: string;
  answers: Record<string, string>;
  withdrawn?: boolean;
}): Promise<ChallengeRoom | null> {
  await syncServerClockOffset();
  const room = await fetchChallengeRoom(params.code);
  if (!room) return null;

  const existingP = room.participants.find((p) => p.profileKey === params.profileKey);
  if (!existingP) return room;
  if (existingP.phase === 'FINISHED' || existingP.phase === 'WITHDRAWN') {
    return room;
  }

  const now = getSyncedNowMs();
  const clampedFinish = room.endsAtMs ? Math.min(now, room.endsAtMs) : now;
  const startMs = room.startedAtMs || room.createdAtMs;
  const durationSeconds = Math.max(1, Math.round((clampedFinish - startMs) / 1000));

  let score = 0;
  let maxScore = 0;

  const essays: Question[] = [];
  const essayAnswers: { questionId: string; answer: string }[] = [];

  // Grade against this player's own paper, not the shared pool: each player only
  // ever sees `questionCount` questions, so the pool's extra questions must not
  // inflate the denominator (4/14 instead of 4/10).
  const myPaper = getPlayerPaper(room, params.profileKey);

  myPaper.forEach((q) => {
    const uAns = (params.answers[q.id] || '').trim();
    if (q.type === 'ESSAY') {
      maxScore += 10;
      essays.push(q);
      essayAnswers.push({ questionId: q.id, answer: uAns });
    } else {
      maxScore += 1;
      if (uAns && q.correctAnswer && uAns === q.correctAnswer.trim()) {
        score += 1;
      }
    }
  });

  if (essays.length > 0 && !params.withdrawn) {
    try {
      const graded = await gradeEssayQuestions(essays, essayAnswers);
      graded.forEach((g) => {
        score += g.score;
      });
    } catch {
      // ignore essay grading error
    }
  }

  const nextParticipants = room.participants.map((p) =>
    p.profileKey === params.profileKey
      ? {
          ...p,
          phase: (params.withdrawn ? 'WITHDRAWN' : 'FINISHED') as ChallengeParticipant['phase'],
          answeredCount: Object.keys(params.answers).filter((k) => Boolean(params.answers[k])).length,
          score,
          maxScore,
          durationSeconds,
          finishedAtMs: clampedFinish,
          isOnline: !params.withdrawn,
          lastHeartbeatMs: now,
        }
      : p
  );

  const allDone = nextParticipants.every(
    (p) => p.phase === 'FINISHED' || p.phase === 'WITHDRAWN'
  );

  const updated: ChallengeRoom = {
    ...room,
    status: allDone ? 'FINISHED' : room.status,
    participants: nextParticipants,
  };
  await persistChallengeRoom(updated);
  return updated;
}

export async function leaveChallengeRoom(
  code: string,
  profileKey: string
): Promise<ChallengeRoom | null> {
  const room = await fetchChallengeRoom(code);
  clearActiveChallengeSession();
  if (!room) return null;

  if (room.status === 'LOBBY') {
    const remaining = room.participants.filter((p) => p.profileKey !== profileKey);
    if (remaining.length === 0) {
      const closed: ChallengeRoom = {
        ...room,
        status: 'CLOSED',
        participants: [],
      };
      await persistChallengeRoom(closed);
      return closed;
    }

    // Transfer host automatically if Host left before match start
    let nextHostKey = room.hostKey;
    if (room.hostKey === profileKey) {
      nextHostKey = remaining[0].profileKey;
    }

    const updated: ChallengeRoom = {
      ...room,
      hostKey: nextHostKey,
      participants: remaining.map((p) => ({
        ...p,
        isHost: p.profileKey === nextHostKey,
      })),
    };
    await persistChallengeRoom(updated);
    return updated;
  }

  if (room.status === 'COUNTDOWN' || room.status === 'PLAYING') {
    // Mark as withdrawn and let remaining players continue; if all gone -> FINISHED/CLOSED
    const savedSess = loadActiveChallengeSession();
    const graded = await gradeAndSubmitChallengeAttempt({
      code,
      profileKey,
      answers: savedSess?.answers || {},
      withdrawn: true,
    });
    if (!graded) return graded;
    // Everyone left the match: the room is empty, so close it instead of
    // leaving a half-played room behind.
    const anybodyLeft = graded.participants.some((p) => p.phase !== 'WITHDRAWN');
    if (!anybodyLeft) {
      const closed: ChallengeRoom = { ...graded, status: 'CLOSED' };
      await persistChallengeRoom(closed);
      return closed;
    }
    return graded;
  }

  return room;
}

export async function triggerChallengeRematch(
  code: string,
  hostKey: string,
  allQuestions: Record<Grade, Question[]>
): Promise<{ room?: ChallengeRoom; error?: string }> {
  const room = await fetchChallengeRoom(code);
  if (!room) return { error: 'الغرفة غير موجودة.' };
  if (room.hostKey !== hostKey) return { error: 'الهوست فقط يقدر يبدأ تحدي جديد.' };

  const freshQuestions = pickChallengeQuestions({
    allQuestions,
    grade: room.grade,
    subjectId: room.subjectId,
    lessonFilter: room.lessonFilter,
    difficulty: room.difficulty,
    count: room.questionCount,
  });

  if (freshQuestions.length < 2) {
    return { error: 'لا توجد أسئلة كافية لإعادة التحدي.' };
  }

  const now = getSyncedNowMs();
  const nextRound = room.round + 1;

  const updated: ChallengeRoom = {
    ...room,
    round: nextRound,
    status: 'LOBBY',
    questionIds: freshQuestions.map((q) => q.id),
    questionsSnapshot: freshQuestions,
    countdownStartAtMs: null,
    startedAtMs: null,
    endsAtMs: null,
    expiresAtMs: now + ROOM_TTL_MS,
    participants: room.participants.map((p) => ({
      ...p,
      phase: 'WAITING',
      answeredCount: 0,
      score: null,
      maxScore: null,
      durationSeconds: null,
      finishedAtMs: null,
      lastHeartbeatMs: now,
    })),
  };

  await persistChallengeRoom(updated);
  return { room: updated };
}

// ---------- Standings & Tie-Breaking Ranking ----------
export function computeChallengeStandings(room: ChallengeRoom): ChallengeStanding[] {
  const sorted = [...room.participants].sort((a, b) => {
    const aWithdrawn = a.phase === 'WITHDRAWN' ? 1 : 0;
    const bWithdrawn = b.phase === 'WITHDRAWN' ? 1 : 0;
    if (aWithdrawn !== bWithdrawn) return aWithdrawn - bWithdrawn;

    const scoreA = a.score ?? 0;
    const scoreB = b.score ?? 0;
    if (scoreB !== scoreA) return scoreB - scoreA;

    const durA = a.durationSeconds ?? 999999;
    const durB = b.durationSeconds ?? 999999;
    return durA - durB;
  });

  const isSamePlace = (a: ChallengeParticipant, b: ChallengeParticipant) =>
    (a.score ?? 0) === (b.score ?? 0) &&
    (a.durationSeconds ?? 999999) === (b.durationSeconds ?? 999999) &&
    (a.phase === 'WITHDRAWN') === (b.phase === 'WITHDRAWN');

  const result: ChallengeStanding[] = [];
  let currentRank = 1;

  sorted.forEach((p, idx) => {
    if (idx > 0) {
      const prev = sorted[idx - 1];
      if (!isSamePlace(p, prev)) currentRank = idx + 1;
    }
    const maxS = p.maxScore || room.questionCount || 1;
    // Tie group around this player (equal score + equal time), used to label
    // joint places as «الأول مكرر» / «الثاني مكرر».
    let tieCount = 1;
    for (let i = idx - 1; i >= 0 && isSamePlace(sorted[i], sorted[i + 1]); i--) tieCount++;
    for (let i = idx + 1; i < sorted.length && isSamePlace(sorted[i], sorted[i - 1]); i++) tieCount++;
    result.push({
      ...p,
      rank: currentRank,
      displayPosition: idx + 1,
      tieCount,
      percentage: Math.round(((p.score ?? 0) / maxS) * 100),
    });
  });

  return result;
}

// ---------- Realtime Subscription + Polling Fallback ----------
export function subscribeToChallengeRoom(params: {
  code: string;
  myParticipant: { profileKey: string; name: string; committee: string };
  onRoomUpdate: (room: ChallengeRoom) => void;
  onBroadcastSignal?: (event: string, payload: any) => void;
  /** Fired on every poll so the screen can show «انقطع الاتصال» and recover. */
  onConnectionState?: (state: { online: boolean; roomFound: boolean }) => void;
}): {
  notifyPeers: (event?: string, payload?: any) => void;
  unsubscribe: () => void;
} {
  let active = true;
  let onlineKeys = new Set<string>([params.myParticipant.profileKey]);

  const applyOnlineState = (room: ChallengeRoom): ChallengeRoom => ({
    ...room,
    participants: room.participants.map((p) => ({
      ...p,
      isOnline:
        p.profileKey === params.myParticipant.profileKey
          ? true
          : onlineKeys.has(p.profileKey) ||
            getSyncedNowMs() - (p.lastHeartbeatMs || 0) < 12000,
    })),
  });

  const pullAndEmit = async () => {
    if (!active) return;
    let room = await fetchChallengeRoom(params.code);
    if (!active) return;
    if (!room) {
      // Distinguish "no such room" from "we cannot reach the server": only the
      // second one is a dropped connection the player should be told about.
      const online = await probeServerConnection();
      if (!active) return;
      params.onConnectionState?.({ online, roomFound: false });
      return;
    }
    room = await promoteRoomIfCountdownElapsed(room);
    if (!active) return;
    params.onConnectionState?.({ online: true, roomFound: true });
    params.onRoomUpdate(applyOnlineState(room));
  };

  let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (supabaseEnabled && supabase) {
    channel = supabase.channel(`challenge_room:${params.code}`, {
      config: { presence: { key: params.myParticipant.profileKey } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        if (!channel || !active) return;
        const state = channel.presenceState();
        onlineKeys = new Set<string>(Object.keys(state));
        void pullAndEmit();
      })
      .on('broadcast', { event: 'room_sync' }, ({ payload }) => {
        if (!active) return;
        if (payload?.event) {
          params.onBroadcastSignal?.(payload.event, payload.data);
        }
        void pullAndEmit();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && channel) {
          await channel.track({
            profileKey: params.myParticipant.profileKey,
            name: params.myParticipant.name,
            at: Date.now(),
          });
        }
      });
  }

  void pullAndEmit();
  const pollTimer = setInterval(() => {
    void pullAndEmit();
  }, 2200);
  // Keep this player's seat alive so the room is not mistaken for empty.
  const beatTimer = setInterval(() => {
    void heartbeatParticipant(params.code, params.myParticipant.profileKey);
  }, 10000);

  return {
    notifyPeers: (event = 'updated', data = {}) => {
      if (channel) {
        void channel.send({
          type: 'broadcast',
          event: 'room_sync',
          payload: { event, data },
        });
      }
      void pullAndEmit();
    },
    unsubscribe: () => {
      active = false;
      clearInterval(pollTimer);
      clearInterval(beatTimer);
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    },
  };
}

// ---------- History, Win Rate, Win Streak, Head-to-Head & Leaderboard ----------
export function loadLocalChallengeHistory(profileKey?: string): ChallengeHistoryEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as ChallengeHistoryEntry[]) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    if (!profileKey) return list;
    return list.filter((h) => h.standings.some((s) => s.profileKey === profileKey));
  } catch {
    return [];
  }
}

export async function recordChallengeResultForPlayer(
  room: ChallengeRoom,
  myProfileKey: string
): Promise<ChallengeHistoryEntry[]> {
  const standings = computeChallengeStandings(room);
  const me = standings.find((s) => s.profileKey === myProfileKey);
  if (!me) return loadLocalChallengeHistory();

  const historyId = `${room.code}_r${room.round}`;
  const currentHistory = loadLocalChallengeHistory();
  if (currentHistory.some((h) => h.id === historyId)) {
    return currentHistory;
  }

  const entry: ChallengeHistoryEntry = {
    id: historyId,
    roomCode: room.code,
    round: room.round,
    subjectTitle: room.subjectTitle,
    gradeTitle: room.gradeTitle,
    difficulty: room.difficulty,
    myRank: me.rank,
    myScore: me.score ?? 0,
    maxScore: me.maxScore ?? room.questionCount,
    myDurationSeconds: me.durationSeconds ?? room.durationSeconds,
    totalPlayers: standings.length,
    didWin: me.rank === 1 && me.phase !== 'WITHDRAWN',
    withdrawn: me.phase === 'WITHDRAWN',
    standings: standings.map((s) => ({
      profileKey: s.profileKey,
      name: s.name,
      committee: s.committee,
      rank: s.rank,
      score: s.score ?? 0,
      maxScore: s.maxScore ?? room.questionCount,
      durationSeconds: s.durationSeconds ?? room.durationSeconds,
      withdrawn: s.phase === 'WITHDRAWN',
    })),
    playedAt: new Date().toISOString(),
  };

  const nextHistory = [entry, ...currentHistory].slice(0, 60);
  try {
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(nextHistory));
  } catch {
    /* ignore */
  }

  // Update Global Challenge Leaderboard
  if (supabaseEnabled) {
    const board = (await loadAppState<ChallengeLeaderboardRow[]>(LEADERBOARD_KEY)) || [];
    const stats = computeMyChallengeMetrics(nextHistory, me.profileKey);
    const updatedRow: ChallengeLeaderboardRow = {
      profileKey: me.profileKey,
      name: me.name,
      committee: me.committee,
      matches: stats.matches,
      wins: stats.wins,
      winRate: stats.winRate,
      currentStreak: stats.currentStreak,
      bestStreak: stats.bestStreak,
      avgPct: stats.avgPct,
      updatedAt: new Date().toISOString(),
    };
    const nextBoard = [...board.filter((r) => r.profileKey !== me.profileKey), updatedRow]
      .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || b.avgPct - a.avgPct)
      .slice(0, 100);
    await saveAppState(LEADERBOARD_KEY, nextBoard);
  }

  return nextHistory;
}

export async function fetchChallengeLeaderboard(): Promise<ChallengeLeaderboardRow[]> {
  if (!supabaseEnabled) return [];
  const board = await loadAppState<ChallengeLeaderboardRow[]>(LEADERBOARD_KEY);
  return Array.isArray(board) ? board : [];
}

export function computeMyChallengeMetrics(
  history: ChallengeHistoryEntry[],
  myProfileKey: string
): {
  matches: number;
  wins: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  avgPct: number;
  headToHead: {
    opponentKey: string;
    opponentName: string;
    opponentCommittee: string;
    matches: number;
    myWins: number;
    theirWins: number;
    ties: number;
  }[];
} {
  const relevant = history.filter((h) => h.standings.some((s) => s.profileKey === myProfileKey));
  const matches = relevant.length;
  const wins = relevant.filter((h) => h.didWin).length;
  const winRate = matches > 0 ? Math.round((wins / matches) * 100) : 0;

  let currentStreak = 0;
  for (const h of relevant) {
    if (h.didWin) currentStreak++;
    else break;
  }

  let bestStreak = 0;
  let run = 0;
  for (const h of [...relevant].reverse()) {
    if (h.didWin) {
      run++;
      bestStreak = Math.max(bestStreak, run);
    } else {
      run = 0;
    }
  }

  const avgPct =
    matches > 0
      ? Math.round(
          relevant.reduce(
            (sum, h) => sum + (h.maxScore > 0 ? (h.myScore / h.maxScore) * 100 : 0),
            0
          ) / matches
        )
      : 0;

  const h2hMap = new Map<
    string,
    {
      opponentKey: string;
      opponentName: string;
      opponentCommittee: string;
      matches: number;
      myWins: number;
      theirWins: number;
      ties: number;
    }
  >();

  relevant.forEach((h) => {
    const me = h.standings.find((s) => s.profileKey === myProfileKey);
    if (!me) return;
    h.standings.forEach((opp) => {
      if (opp.profileKey === myProfileKey) return;
      const cur = h2hMap.get(opp.profileKey) || {
        opponentKey: opp.profileKey,
        opponentName: opp.name,
        opponentCommittee: opp.committee,
        matches: 0,
        myWins: 0,
        theirWins: 0,
        ties: 0,
      };
      cur.matches += 1;
      if (me.rank < opp.rank) cur.myWins += 1;
      else if (opp.rank < me.rank) cur.theirWins += 1;
      else cur.ties += 1;
      h2hMap.set(opp.profileKey, cur);
    });
  });

  return {
    matches,
    wins,
    winRate,
    currentStreak,
    bestStreak,
    avgPct,
    headToHead: Array.from(h2hMap.values()).sort((a, b) => b.matches - a.matches),
  };
}

// ---------- Challenge Invitations ----------
export async function sendChallengeInvitation(params: {
  targetName: string;
  targetCommittee: string;
  fromName: string;
  fromCommittee: string;
  roomCode: string;
  subjectTitle: string;
  gradeTitle: string;
}): Promise<void> {
  const targetKey = buildProfileKey(params.targetName, params.targetCommittee);
  const inv: ChallengeInvitation = {
    id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    roomCode: params.roomCode,
    fromName: params.fromName,
    fromCommittee: params.fromCommittee,
    subjectTitle: params.subjectTitle,
    gradeTitle: params.gradeTitle,
    createdAt: new Date().toISOString(),
  };

  if (supabaseEnabled) {
    const existing = (await loadAppState<ChallengeInvitation[]>(`${INVITE_PREFIX}${targetKey}`)) || [];
    const next = [inv, ...existing].slice(0, 10);
    await saveAppState(`${INVITE_PREFIX}${targetKey}`, next);
  }
}

export async function fetchMyChallengeInvitations(
  myProfileKey: string
): Promise<ChallengeInvitation[]> {
  if (!supabaseEnabled) return [];
  const items = await loadAppState<ChallengeInvitation[]>(`${INVITE_PREFIX}${myProfileKey}`);
  return Array.isArray(items) ? items : [];
}

export async function dismissChallengeInvitation(
  myProfileKey: string,
  inviteId: string
): Promise<ChallengeInvitation[]> {
  const existing = await fetchMyChallengeInvitations(myProfileKey);
  const next = existing.filter((i) => i.id !== inviteId);
  if (supabaseEnabled) {
    await saveAppState(`${INVITE_PREFIX}${myProfileKey}`, next);
  }
  return next;
}
