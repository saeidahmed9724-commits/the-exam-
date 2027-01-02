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
import { buildProfileKey, profileKeyOf } from './profileService';
import {
  RoomApiError,
  cacheRoom,
  clearSeat,
  guestPlayerId,
  loadSeat,
  readCachedRoom,
  roomApi,
  saveSeat,
} from './roomApi';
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
  | 'other_room'
  | 'not_in_room'
  | 'not_yours'
  | 'not_host'
  | 'need_players'
  | 'not_all_ready'
  | 'someone_offline'
  | 'invite_not_found'
  | 'invite_expired'
  | 'busy'
  | 'server_error'
  | 'no_questions'
  | 'offline'
  | 'not_found'
  | 'closed'
  | 'started'
  | 'full'
  | 'kicked'
  | 'duplicate'
  | 'rate_limited'
  | 'network'
  | 'pending_approval'
  | 'invite_only'
  | 'not_friend'
  | 'refused';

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
  pending_approval: {
    title: 'مستني موافقة صاحب الغرفة',
    body: 'الغرفة دي بتفتح بموافقة صاحبها. طلبك وصل، وأول ما يوافق هتدخل على طول — سيب الصفحة مفتوحة.',
  },
  invite_only: {
    title: 'الغرفة بالدعوات بس',
    body: 'صاحب الغرفة قافل الدخول بالكود. اطلب منه يبعتلك دعوة من جوه الغرفة.',
  },
  not_friend: {
    title: 'الغرفة لأصدقاء صاحبها',
    body: 'الدخول بالكود مقفول هنا. ابعتله طلب صداقة، وبعد ما يقبله هتقدر تدخل.',
  },
  refused: {
    title: 'صاحب الغرفة رفض الطلب',
    body: 'مش هتقدر تدخل الغرفة دي. تقدر تعمل غرفة بنفسك وتدعو أصحابك.',
  },
  not_yours: {
    title: 'المقعد مش مقعدك',
    body: 'الجلسة دي مش بتاعتك. ارجع للغرفة من نفس الجهاز أو ادخل من جديد.',
  },
  not_host: {
    title: 'ده لصاحب الغرفة بس',
    body: 'الإجراء ده متاح لصاحب الغرفة فقط.',
  },
  need_players: {
    title: 'محتاج لاعبين',
    body: 'لازم لاعبين على الأقل عشان يبدأ التحدي.',
  },
  not_all_ready: {
    title: 'مستنيين الاستعداد',
    body: 'في لاعبين لسه ما ضغطوش «جاهز».',
  },
  someone_offline: {
    title: 'في لاعب مش متصل',
    body: 'في لاعب في الغرفة مش متصل دلوقتي — استنى يرجع أو استبعده.',
  },
  invite_not_found: {
    title: 'الدعوة مش موجودة',
    body: 'الدعوة دي اتلغت أو اتبعتت لحد تاني.',
  },
  invite_expired: {
    title: 'الدعوة انتهت',
    body: 'صلاحية الدعوة خلصت. اطلب من صاحبك يبعتها تاني.',
  },
  busy: {
    title: 'الغرفة بتتحدث',
    body: 'في حد بيعمل تحديث في نفس اللحظة — جرّب تاني بعد لحظة.',
  },
  server_error: {
    title: 'حصلت مشكلة',
    body: 'مش قادر أكمل العملية دلوقتي — جرّب تاني.',
  },
  no_questions: {
    title: 'مفيش أسئلة كفاية',
    body: 'البنك مفيهوش أسئلة كفاية للمادة دي.',
  },
  offline: {
    title: 'النت قطع',
    body: 'مش قادر أوصل للسيرفر دلوقتي. اتأكد من النت وجرّب تاني.',
  },
  other_room: {
    title: 'انت في غرفة تانية',
    body: 'أنت موجود حاليًا في غرفة أخرى، هل تريد مغادرتها والانضمام إلى الغرفة الجديدة؟',
  },
  not_in_room: {
    title: 'مش في الغرفة',
    body: 'مقعدك في الغرفة دي مش موجود — ادخل من جديد.',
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
/** Turns «١٢٣٤٥٦», a pasted code, or a pasted invite link into the 6-digit code. */
export function normalizeRoomCode(raw: string): string {
  const digits = String(raw || '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  const match = digits.match(/(\d{6})/);
  return match ? match[1] : '';
}

/** The stable id this player is known by on the server. */
export function challengePlayerId(identity: StudentIdentity): string {
  const committee = Number(identity.committee);
  const guest = !Number.isFinite(committee) || committee < 1 || committee > 26;
  return guest ? guestPlayerId() : profileKeyOf(identity);
}

function isGuestIdentityValue(identity: StudentIdentity): boolean {
  const committee = Number(identity.committee);
  return !Number.isFinite(committee) || committee < 1 || committee > 26;
}

function errorText(code: string): string {
  const known = CHALLENGE_JOIN_ERRORS[code as ChallengeJoinErrorCode];
  return known ? known.body : 'حصلت مشكلة غير متوقعة — جرّب تاني.';
}

/**
 * The server owns the room. A read goes to the API; the local cache is only
 * painted while the request is in flight, never used as the answer when the
 * network is down (that is what the reconnect state is for).
 */
export async function fetchChallengeRoom(code: string): Promise<ChallengeRoom | null> {
  const clean = normalizeRoomCode(code);
  if (!clean) return null;
  try {
    const res = await roomApi({ action: 'snapshot', code: clean });
    const room = (res.room as unknown as ChallengeRoom) || null;
    if (room) cacheRoom(room);
    return room;
  } catch {
    return null;
  }
}

/** Display cache only — the room itself is written by the server. */
export async function persistChallengeRoom(room: ChallengeRoom): Promise<void> {
  cacheRoom(room);
}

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
  questionSeconds?: number;
  privacy?: 'open' | 'friends' | 'approval' | 'invite';
  allQuestions: Record<Grade, Question[]>;
}): Promise<{ room?: ChallengeRoom; error?: string; errorCode?: string }> {
  await syncServerClockOffset();
  const questions = pickChallengeQuestions({
    allQuestions: params.allQuestions,
    grade: params.grade,
    subjectId: params.subjectId,
    lessonFilter: params.lessonFilter,
    difficulty: params.difficulty,
    count: params.questionCount + 4,
  });

  if (questions.length < 2) {
    return {
      error: 'لا توجد أسئلة كافية لهذه المادة/الصف لإنشاء تحدي (الحد الأدنى سؤالان).',
      errorCode: 'no_questions',
    };
  }

  const playerId = challengePlayerId(params.hostIdentity);
  // Same id for every tap inside a 5-second window: a double tap or a slow
  // network returns the room that already exists instead of a second one.
  const requestId = `${playerId}:${Math.floor(Date.now() / 5000)}`;

  try {
    const res = await roomApi({
      action: 'create',
      playerId,
      requestId,
      name: params.hostIdentity.name,
      committee: params.hostIdentity.committee,
      guest: isGuestIdentityValue(params.hostIdentity),
      maxPlayers: params.maxPlayers,
      settings: {
        grade: params.grade,
        gradeTitle: params.gradeTitle,
        subjectId: params.subjectId,
        subjectTitle: params.subjectTitle,
        lessonFilter: params.lessonFilter,
        difficulty: params.difficulty,
        questionCount: Math.min(params.questionCount, questions.length),
        durationMinutes: params.durationMinutes,
        questionSeconds: Math.max(10, Math.round(params.questionSeconds ?? 30)),
        // Anyone with the code by default: the invite link has to keep working.
        privacy: params.privacy ?? 'open',
      },
      questions,
    });
    const room = res.room as unknown as ChallengeRoom;
    if (res.you) saveSeat(room.code, res.you);
    cacheRoom(room);
    saveActiveChallengeSession({
      code: room.code,
      round: room.round,
      profileKey: playerId,
      answers: {},
      updatedAt: getSyncedNowMs(),
    });
    return { room };
  } catch (error) {
    const code = error instanceof RoomApiError ? error.code : 'server_error';
    return { error: errorText(code), errorCode: code };
  }
}

export async function joinChallengeRoom(params: {
  code: string;
  identity: StudentIdentity;
  /** Confirmed switch: leave the current room and take this seat. */
  force?: boolean;
}): Promise<{
  room?: ChallengeRoom;
  error?: string;
  errorCode?: ChallengeJoinErrorCode;
  otherRoom?: { code: string; subjectTitle: string; status: string };
  requestId?: string;
}> {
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

  const code = normalizeRoomCode(params.code);
  if (!code) {
    return { error: 'أدخل كود غرفة مكون من 6 أرقام.', errorCode: 'invalid_code' };
  }

  const playerId = challengePlayerId(params.identity);
  const seat = loadSeat(code);
  try {
    const res = await roomApi({
      action: 'join',
      code,
      playerId,
      name: params.identity.name,
      committee: params.identity.committee,
      guest: isGuestIdentityValue(params.identity),
      session: seat?.session,
      force: Boolean(params.force),
    });
    const room = res.room as unknown as ChallengeRoom;
    if (res.you) saveSeat(code, res.you);
    cacheRoom(room);
    const previous = loadActiveChallengeSession();
    saveActiveChallengeSession({
      code: room.code,
      round: room.round,
      profileKey: playerId,
      answers:
        previous && previous.code === room.code && previous.round === room.round
          ? previous.answers || {}
          : {},
      updatedAt: getSyncedNowMs(),
    });
    return { room };
  } catch (error) {
    const errCode = (error instanceof RoomApiError ? error.code : 'server_error') as ChallengeJoinErrorCode;
    const extra = error instanceof RoomApiError ? (error.extra || {}) : {};
    return {
      error: errorText(errCode),
      errorCode: errCode,
      requestId: extra.requestId ? String(extra.requestId) : undefined,
      otherRoom: extra.otherCode
        ? {
            code: String(extra.otherCode),
            subjectTitle: String(extra.otherSubject || ''),
            status: String(extra.otherStatus || ''),
          }
        : undefined,
    };
  }
}

async function roomMutation(
  action: string,
  code: string,
  playerId: string,
  extra: Record<string, unknown> = {}
): Promise<{ room?: ChallengeRoom; error?: string; detail?: string }> {
  // A tap can land a beat before this device finished storing its seat token
  // (right after joining). Wait for the token instead of dropping the action.
  for (let attempt = 0; attempt < 3; attempt++) {
    const seat = loadSeat(code);
    if (!seat) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      continue;
    }
    try {
      const res = await roomApi({ action, code, playerId, session: seat.session, ...extra });
      const room = (res.room as unknown as ChallengeRoom) || undefined;
      if (room) cacheRoom(room);
      return { room };
    } catch (error) {
      const errCode = error instanceof RoomApiError ? error.code : 'server_error';
      if (errCode === 'not_yours' && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      return {
        error: errCode,
        detail: error instanceof RoomApiError ? error.detail : undefined,
      };
    }
  }
  return { error: 'not_yours' };
}

/** One room action straight through the engine (used by the invite window). */
export const roomAction = roomMutation;

/** Idempotent by construction now: the server sets the flag once. */
export async function setParticipantReady(
  code: string,
  profileKey: string,
  ready: boolean
): Promise<ChallengeRoom | null> {
  const res = await roomMutation('ready', code, profileKey, { ready });
  return res.room ?? null;
}

export async function toggleParticipantReady(
  code: string,
  profileKey: string
): Promise<ChallengeRoom | null> {
  const room = await fetchChallengeRoom(code);
  if (!room || room.status !== 'LOBBY') return room;
  const me = room.participants.find((p) => p.profileKey === profileKey);
  const res = await roomMutation('ready', code, profileKey, { ready: me?.phase !== 'READY' });
  return res.room ?? null;
}

export async function kickChallengeParticipant(
  code: string,
  hostKey: string,
  targetKey: string
): Promise<ChallengeRoom | null> {
  const res = await roomMutation('kick', code, hostKey, { targetId: targetKey });
  return res.room ?? null;
}

export async function startChallengeCountdown(
  code: string,
  hostKey: string
): Promise<{ room?: ChallengeRoom; error?: string; errorCode?: string }> {
  await syncServerClockOffset();
  const res = await roomMutation('start', code, hostKey);
  if (res.error) {
    return { error: errorText(res.error), errorCode: res.error };
  }
  return { room: res.room };
}


/** Pending join requests for rooms this player hosts (privacy = بموافقتي). */
export interface PendingJoinRequest {
  id: string;
  roomCode: string;
  fromKey: string;
  fromName: string;
  fromFriendId?: string;
  createdMs: number;
}

export async function fetchJoinRequests(hostKey: string): Promise<PendingJoinRequest[]> {
  if (!supabase || !hostKey) return [];
  try {
    const { data, error } = await supabase.rpc('room_join_requests', { p_host: hostKey });
    if (error) return [];
    const rows = (data as { requests?: PendingJoinRequest[] } | null)?.requests;
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

/** Where the asker stands: none, waiting, let in, or refused. */
export async function fetchJoinStatus(
  code: string,
  playerKey: string
): Promise<'none' | 'pending' | 'approved' | 'refused'> {
  if (!supabase || !code || !playerKey) return 'none';
  try {
    const { data, error } = await supabase.rpc('room_join_status', {
      p_code: normalizeRoomCode(code),
      p_player: playerKey,
    });
    if (error) return 'none';
    const status = (data as { status?: string } | null)?.status;
    return status === 'pending' || status === 'approved' || status === 'refused' ? status : 'none';
  } catch {
    return 'none';
  }
}

/** COUNTDOWN → PLAYING is a clock fact, so it is derived locally, never written. */
export async function promoteRoomIfCountdownElapsed(
  room: ChallengeRoom
): Promise<ChallengeRoom> {
  const now = getSyncedNowMs();
  if (room.status === 'COUNTDOWN' && room.startedAtMs && now >= room.startedAtMs) {
    return { ...room, status: 'PLAYING' };
  }
  return room;
}

export async function updateParticipantProgress(
  code: string,
  profileKey: string,
  answeredCount: number
): Promise<ChallengeRoom | null> {
  const res = await roomMutation('heartbeat', code, profileKey, { answeredCount });
  return res.room ?? null;
}

/** Answers are published with the final submit; nothing is written per tap. */
export async function publishParticipantAnswers(
  code: string,
  profileKey: string,
  answers: Record<string, string>
): Promise<ChallengeRoom | null> {
  const session = loadActiveChallengeSession();
  if (session && session.code === code) {
    saveActiveChallengeSession({ ...session, answers, updatedAt: getSyncedNowMs() });
  }
  void profileKey;
  return null;
}

export async function gradeAndSubmitChallengeAttempt(params: {
  code: string;
  profileKey: string;
  answers: Record<string, string>;
  withdrawn?: boolean;
}): Promise<ChallengeRoom | null> {
  // The server grades the paper this player was actually shown.
  const cached = readCachedRoom(params.code);
  const paperIds = cached ? getPlayerPaper(cached, params.profileKey).map((q) => q.id) : [];
  const res = await roomMutation('submit', params.code, params.profileKey, {
    answers: params.answers,
    paperIds,
    withdrawn: Boolean(params.withdrawn),
  });
  return res.room ?? null;
}

export async function leaveChallengeRoom(
  code: string,
  profileKey: string
): Promise<ChallengeRoom | null> {
  const res = await roomMutation('leave', code, profileKey);
  clearActiveChallengeSession();
  clearSeat(code);
  return res.room ?? null;
}

export async function triggerChallengeRematch(
  code: string,
  hostKey: string,
  allQuestions: Record<Grade, Question[]>
): Promise<{ room?: ChallengeRoom; error?: string }> {
  const room = await fetchChallengeRoom(code);
  if (!room) return { error: 'الغرفة غير موجودة.' };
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
  const res = await roomMutation('rematch', code, hostKey, { questions: freshQuestions });
  if (res.error) return { error: errorText(res.error) };
  return { room: res.room };
}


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


/**
 * Set this player's ready state explicitly (idempotent) and confirm it stuck.
 * Two players tapping «مستعد» at the same moment used to lose one write
 * (fetch -> edit -> persist is not atomic), which left the host's tap reading
 * as Waiting and needed a second tap. Re-read after writing and retry.
 */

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

  // One snapshot request at a time. Before this, a slow network let the 2.2s
  // poll stack up requests faster than they resolved, which is what made the
  // challenge screen hang on phones.
  let pulling = false;
  let pullAgain = false;
  const pullAndEmit = async () => {
    if (!active) return;
    if (pulling) {
      pullAgain = true;
      return;
    }
    pulling = true;
    try {
      const res = await roomApi({ action: 'snapshot', code: params.code });
      if (!active) return;
      const snapshot = res.room as unknown as ChallengeRoom | undefined;
      if (!snapshot) {
        params.onConnectionState?.({ online: true, roomFound: false });
        return;
      }
      // The countdown ends on the clock. If the server says COUNTDOWN but the
      // start time has passed, treat it as PLAYING right here instead of waiting
      // for a state change that nobody writes.
      const live = await promoteRoomIfCountdownElapsed(snapshot);
      cacheRoom(live);
      params.onConnectionState?.({ online: true, roomFound: true });
      params.onRoomUpdate(applyOnlineState(live));
    } catch (error) {
      if (!active) return;
      const code = error instanceof RoomApiError ? error.code : 'server_error';
      if (code === 'offline' || code === 'server_error') {
        params.onConnectionState?.({ online: false, roomFound: false });
      } else {
        params.onConnectionState?.({ online: true, roomFound: false });
      }
    } finally {
      pulling = false;
      if (pullAgain && active) {
        pullAgain = false;
        void pullAndEmit();
      }
    }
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
  // One beat at a time, and none while the tab is hidden.
  let beating = false;
  const beatTimer = setInterval(() => {
    if (beating) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    beating = true;
    void roomMutation('heartbeat', params.code, params.myParticipant.profileKey)
      .catch(() => undefined)
      .finally(() => {
        beating = false;
      });
  }, 12000);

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

/**
 * Invitations the player has not answered yet.
 *
 * Two places hold them: the room engine writes a real invite into the player's
 * server inbox (challenge_inbox::), and the older in-hub invite flow keeps a
 * local list (challenge_invite::). Both are read and merged by id, so an invite
 * sent from inside a room is visible on every screen.
 */
export async function fetchMyChallengeInvitations(
  myProfileKey: string
): Promise<ChallengeInvitation[]> {
  if (!supabaseEnabled) return [];
  const [local, server] = await Promise.all([
    loadAppState<ChallengeInvitation[]>(`${INVITE_PREFIX}${myProfileKey}`).catch(() => []),
    roomApi({ action: 'invites', playerId: myProfileKey }).catch(() => null),
  ]);
  const merged = new Map<string, ChallengeInvitation>();
  const fromServer = Array.isArray((server as { invites?: unknown[] } | null)?.invites)
    ? ((server as { invites: Record<string, unknown>[] }).invites)
    : [];
  for (const raw of fromServer) {
    const id = String(raw.id || '');
    if (!id) continue;
    const status = String(raw.status || 'sent');
    if (status !== 'sent' && status !== 'pending') continue;
    const expires = Number(raw.expiresAtMs || 0);
    if (expires && expires < Date.now()) continue;
    merged.set(id, {
      id,
      roomCode: String(raw.code || raw.roomCode || ''),
      fromName: String(raw.fromName || ''),
      fromCommittee: String(raw.fromCommittee || ''),
      subjectTitle: String(raw.subjectTitle || ''),
      gradeTitle: String(raw.gradeTitle || ''),
      createdAt: new Date(Number(raw.createdAtMs || Date.now())).toISOString(),
    });
  }
  // The server keeps the inbox and knows which rooms still exist. When it
  // answered, a local invite it did not list is one whose room is gone or
  // closed, so it must not be shown; the local list only covers a failed read.
  const serverAnswered = Boolean(server && (server as { ok?: boolean }).ok);
  if (!serverAnswered) {
    for (const inv of Array.isArray(local) ? local : []) {
      if (inv?.id && !merged.has(inv.id)) merged.set(inv.id, inv);
    }
  }
  return [...merged.values()].filter((inv) => Boolean(inv.roomCode));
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
