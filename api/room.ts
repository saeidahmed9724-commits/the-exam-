import crypto from 'node:crypto';
import { z } from 'zod';
import { serviceEnv } from './_lib/adminAuth.js';

/**
 * Server-authoritative multiplayer rooms.
 *
 * The browser no longer writes room state. Every mutation (join, leave, ready,
 * heartbeat, kick, start, settings, close, invites, submit) goes through this
 * endpoint, which:
 *   1. reads the room row,
 *   2. applies one mutation to a copy,
 *   3. writes it back with a compare-and-set on `value->>rev`.
 *
 * The compare-and-set is what makes concurrent joins safe: two requests that
 * read rev 7 both try to write rev 8, PostgREST applies the update to the first
 * one only (`?value->>rev=eq.7` no longer matches), and the loser retries on the
 * fresh state. No browser ever does read-modify-write on the room, so a player
 * can no longer vanish, be duplicated, or overwrite someone else's READY.
 *
 * Room rows live under the existing `challenge_room::<code>` key in app_state,
 * so nothing is migrated and no existing row is dropped.
 */

// ---------- constants ----------
const ROOM_PREFIX = 'challenge_room::';
const INBOX_PREFIX = 'challenge_inbox::';
const PLAYER_PREFIX = 'challenge_player::';
const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const COUNTDOWN_MS = 5000;
const ONLINE_MS = 12_000; // a seat with no heartbeat this long shows as disconnected
const RECONNECT_GRACE_MS = 60_000; // the seat is held this long after a drop
const INVITE_TTL_MS = 30 * 60 * 1000;
const MAX_PLAYERS = 4;
const MIN_PLAYERS = 2;
const CAS_RETRIES = 8;

// ---------- types ----------
type Phase = 'WAITING' | 'READY' | 'PLAYING' | 'FINISHED' | 'WITHDRAWN';
type RoomStatus = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'FINISHED' | 'CLOSED';
type InviteStatus = 'sent' | 'accepted' | 'joined' | 'declined' | 'expired' | 'cancelled';

interface RoomSettings {
  grade: string;
  gradeTitle: string;
  subjectId: string;
  subjectTitle: string;
  lessonFilter: 'ALL' | 'IMPORTANT';
  difficulty: string;
  questionCount: number;
  durationMinutes: number;
  questionSeconds: number;
}

interface RoomPlayer {
  id: string;
  name: string;
  committee: string;
  guest: boolean;
  isHost: boolean;
  phase: Phase;
  joinedAtMs: number;
  lastSeenMs: number;
  answeredCount: number;
  score: number | null;
  maxScore: number | null;
  durationSeconds: number | null;
  finishedAtMs: number | null;
  answers?: Record<string, string>;
  /** Secret: returned only to the player it belongs to. */
  session: string;
}

interface RoomInvite {
  id: string;
  code: string;
  targetId: string;
  targetName: string;
  targetCommittee: string;
  fromId: string;
  fromName: string;
  status: InviteStatus;
  createdAtMs: number;
  expiresAtMs: number;
}

interface QuestionLike {
  id: string;
  type?: string;
  correctAnswer?: string;
  options?: string[];
}

interface RoomRow {
  rev: number;
  code: string;
  round: number;
  hostId: string;
  status: RoomStatus;
  maxPlayers: number;
  settings: RoomSettings;
  questions: QuestionLike[];
  questionStartAtMs: number | null;
  questionSeconds: number;
  countdownStartAtMs: number | null;
  startedAtMs: number | null;
  endsAtMs: number | null;
  createdAtMs: number;
  expiresAtMs: number;
  updatedAtMs: number;
  players: RoomPlayer[];
  kicked: string[];
  invites: RoomInvite[];
  createRequestId?: string;
}

interface PlayerIndex {
  rev: number;
  playerId: string;
  code: string | null;
  updatedAtMs: number;
}

interface Inbox {
  rev: number;
  invites: RoomInvite[];
}

// ---------- supabase plumbing ----------
function env() {
  const { url, key } = serviceEnv();
  return { url, key };
}

function headers(key: string, prefer?: string): Record<string, string> {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...(prefer ? { Prefer: prefer } : {}),
  };
}

async function sbGet<T>(path: string): Promise<T | null> {
  const { url, key } = env();
  if (!url || !key) throw new Error('supabase_service_not_configured');
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: 'GET',
    headers: headers(key),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as T[];
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

async function sbInsert(key: string, value: unknown, merge = false): Promise<boolean> {
  const { url, key: svc } = env();
  const res = await fetch(`${url}/rest/v1/app_state`, {
    method: 'POST',
    headers: headers(svc, merge ? 'resolution=merge-duplicates,return=minimal' : 'return=minimal'),
    body: JSON.stringify([{ key, value, updated_at: new Date().toISOString() }]),
    signal: AbortSignal.timeout(8000),
  });
  return res.ok;
}

async function sbCas(
  key: string,
  expectedRev: number,
  value: unknown
): Promise<boolean> {
  const { url, key: svc } = env();
  const filter = `key=eq.${encodeURIComponent(key)}&value->>rev=eq.${expectedRev}`;
  const res = await fetch(`${url}/rest/v1/app_state?${filter}`, {
    method: 'PATCH',
    headers: headers(svc, 'return=representation'),
    body: JSON.stringify({ value, updated_at: new Date().toISOString() }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return false;
  const rows = (await res.json()) as unknown[];
  return Array.isArray(rows) && rows.length === 1;
}

async function loadRoom(code: string): Promise<RoomRow | null> {
  const row = await sbGet<{ value: RoomRow }>(
    `app_state?select=value&key=eq.${encodeURIComponent(ROOM_PREFIX + code)}`
  );
  const room = row?.value;
  if (!room || typeof room !== 'object') return null;
  return normalizeRoom(room, code);
}

function normalizeRoom(raw: Partial<RoomRow>, code: string): RoomRow {
  return {
    rev: typeof raw.rev === 'number' ? raw.rev : 0,
    code,
    round: raw.round ?? 1,
    hostId: raw.hostId ?? '',
    status: (raw.status as RoomStatus) ?? 'LOBBY',
    maxPlayers: Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, raw.maxPlayers ?? MAX_PLAYERS)),
    settings: (raw.settings as RoomSettings) ?? {
      grade: '2',
      gradeTitle: '',
      subjectId: 'ALL',
      subjectTitle: '',
      lessonFilter: 'ALL',
      difficulty: 'medium',
      questionCount: 10,
      durationMinutes: 5,
      questionSeconds: 30,
    },
    questions: Array.isArray(raw.questions) ? raw.questions : [],
    questionStartAtMs: raw.questionStartAtMs ?? null,
    questionSeconds: raw.questionSeconds ?? 30,
    countdownStartAtMs: raw.countdownStartAtMs ?? null,
    startedAtMs: raw.startedAtMs ?? null,
    endsAtMs: raw.endsAtMs ?? null,
    createdAtMs: raw.createdAtMs ?? Date.now(),
    expiresAtMs: raw.expiresAtMs ?? Date.now() + ROOM_TTL_MS,
    updatedAtMs: raw.updatedAtMs ?? Date.now(),
    players: Array.isArray(raw.players) ? raw.players : [],
    kicked: Array.isArray(raw.kicked) ? raw.kicked : [],
    invites: Array.isArray(raw.invites) ? raw.invites : [],
    createRequestId: raw.createRequestId,
  };
}

type MutationResult =
  | { kind: 'ok'; next: RoomRow; result?: Record<string, unknown> }
  | { kind: 'error'; error: string; detail?: string }
  | { kind: 'noop'; result?: Record<string, unknown> };

/** Read-modify-write with compare-and-set; the browser never does this. */
async function mutateRoom(
  code: string,
  mutator: (room: RoomRow, now: number) => MutationResult
): Promise<{ room?: RoomRow; result?: Record<string, unknown>; error?: string; detail?: string }> {
  for (let attempt = 0; attempt < CAS_RETRIES; attempt++) {
    const room = await loadRoom(code);
    if (!room) return { error: 'not_found' };
    const now = Date.now();
    const outcome = mutator(room, now);
    if (outcome.kind === 'error') return { error: outcome.error, detail: outcome.detail };
    if (outcome.kind === 'noop') return { room, result: outcome.result };
    const next: RoomRow = { ...outcome.next, rev: room.rev + 1, updatedAtMs: now };
    if (await sbCas(ROOM_PREFIX + code, room.rev, next)) {
      return { room: next, result: outcome.result };
    }
  }
  return { error: 'busy' };
}

// ---------- view ----------
const OFFLINE_NOW = () => Date.now();

function publicRoom(room: RoomRow, now: number) {
  const seen = (p: RoomPlayer) => now - (p.lastSeenMs || 0) < ONLINE_MS;
  return {
    code: room.code,
    round: room.round,
    hostKey: room.hostId,
    status: room.status,
    maxPlayers: room.maxPlayers,
    grade: room.settings.grade,
    gradeTitle: room.settings.gradeTitle,
    subjectId: room.settings.subjectId,
    subjectTitle: room.settings.subjectTitle,
    lessonFilter: room.settings.lessonFilter,
    difficulty: room.settings.difficulty,
    questionCount: room.settings.questionCount,
    durationSeconds: Math.max(60, Math.round(room.settings.durationMinutes * 60)),
    questionSeconds: room.questionSeconds,
    questionIds: room.questions.map((q) => q.id),
    questionsSnapshot: room.questions,
    createdAtMs: room.createdAtMs,
    expiresAtMs: room.expiresAtMs,
    countdownStartAtMs: room.countdownStartAtMs,
    startedAtMs: room.startedAtMs,
    endsAtMs: room.endsAtMs,
    questionStartAtMs: room.questionStartAtMs,
    kickedKeys: room.kicked,
    participants: room.players.map((p) => ({
      profileKey: p.id,
      name: p.name,
      committee: p.committee,
      isHost: p.isHost,
      isOnline: seen(p),
      phase: p.phase,
      answeredCount: p.answeredCount,
      score: p.score,
      maxScore: p.maxScore,
      durationSeconds: p.durationSeconds,
      finishedAtMs: p.finishedAtMs,
      joinedAtMs: p.joinedAtMs,
      lastHeartbeatMs: p.lastSeenMs,
      guest: p.guest,
      reconnecting: p.phase !== 'WITHDRAWN' && !seen(p) && now - p.lastSeenMs < RECONNECT_GRACE_MS,
      answers: p.answers,
    })),
    invites: room.invites.map((i) => ({
      id: i.id,
      targetName: i.targetName,
      targetCommittee: i.targetCommittee,
      status: inviteStatus(i, room, now),
    })),
  };
}

function inviteStatus(invite: RoomInvite, room: RoomRow, now: number): InviteStatus {
  if (invite.status === 'joined') return 'joined';
  if (invite.status === 'declined') return 'declined';
  if (invite.status === 'accepted') return 'accepted';
  if (room.status === 'CLOSED') return 'cancelled';
  if (room.status !== 'LOBBY') return 'expired';
  if (invite.expiresAtMs < now) return 'expired';
  const joined = room.players.some((p) => p.id === invite.targetId);
  return joined ? 'joined' : 'sent';
}

// ---------- identity ----------
const PlayerIdField = z
  .string()
  .trim()
  .min(3)
  .max(120)
  .regex(/^[A-Za-z0-9_\-:.]{3,120}$/, 'invalid_player_id');

function newSession(): string {
  return crypto.randomBytes(24).toString('hex');
}

function newRoomCode(): string {
  const n = crypto.randomInt(100000, 1000000);
  return String(n);
}

function findPlayer(room: RoomRow, playerId: string): RoomPlayer | undefined {
  return room.players.find((p) => p.id === playerId);
}

function hostTransfer(room: RoomRow, now: number): RoomRow {
  if (room.players.length === 0) {
    return { ...room, hostId: '', status: 'CLOSED' };
  }
  const online = room.players
    .filter((p) => now - p.lastSeenMs < ONLINE_MS)
    .sort((a, b) => a.joinedAtMs - b.joinedAtMs);
  const oldest = online[0] || [...room.players].sort((a, b) => a.joinedAtMs - b.joinedAtMs)[0];
  return {
    ...room,
    hostId: oldest.id,
    players: room.players.map((p) => ({ ...p, isHost: p.id === oldest.id })),
  };
}

function closeIfEmpty(room: RoomRow, now: number): RoomRow {
  const active = room.players.filter(
    (p) => p.phase !== 'WITHDRAWN' && now - p.lastSeenMs < RECONNECT_GRACE_MS
  );
  if (active.length > 0) return room;
  return { ...room, status: 'CLOSED', hostId: '' };
}

// ---------- rate limit (per instance) ----------
const hits = new Map<string, { count: number; resetAt: number }>();
function rateLimited(bucket: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const cur = hits.get(bucket);
  if (!cur || now > cur.resetAt) {
    hits.set(bucket, { count: 1, resetAt: now + windowMs });
    return false;
  }
  cur.count += 1;
  return cur.count > limit;
}

// ---------- player index + inbox ----------
async function loadIndex(playerId: string): Promise<PlayerIndex | null> {
  const row = await sbGet<{ value: PlayerIndex }>(
    `app_state?select=value&key=eq.${encodeURIComponent(PLAYER_PREFIX + playerId)}`
  );
  return row?.value ?? null;
}

async function saveIndex(playerId: string, code: string | null): Promise<void> {
  const cur = await loadIndex(playerId);
  const next: PlayerIndex = {
    rev: (cur?.rev ?? 0) + 1,
    playerId,
    code,
    updatedAtMs: Date.now(),
  };
  if (!cur) await sbInsert(PLAYER_PREFIX + playerId, next);
  else if (!(await sbCas(PLAYER_PREFIX + playerId, cur.rev, next))) {
    const again = await loadIndex(playerId);
    await sbCas(PLAYER_PREFIX + playerId, again?.rev ?? 0, { ...next, rev: (again?.rev ?? 0) + 1 });
  }
}

async function loadInbox(playerId: string): Promise<Inbox> {
  const row = await sbGet<{ value: Inbox }>(
    `app_state?select=value&key=eq.${encodeURIComponent(INBOX_PREFIX + playerId)}`
  );
  const value = row?.value;
  if (!value || !Array.isArray(value.invites)) return { rev: 0, invites: [] };
  return { rev: value.rev ?? 0, invites: value.invites };
}

async function writeInbox(playerId: string, invites: RoomInvite[]): Promise<void> {
  const cur = await loadInbox(playerId);
  const next: Inbox = { rev: cur.rev + 1, invites: invites.slice(0, 40) };
  if (cur.rev === 0) await sbInsert(INBOX_PREFIX + playerId, next);
  else if (!(await sbCas(INBOX_PREFIX + playerId, cur.rev, next))) {
    const again = await loadInbox(playerId);
    await sbCas(INBOX_PREFIX + playerId, again.rev, { ...next, rev: again.rev + 1 });
  }
}

// ---------- validation ----------
const NameField = z.string().trim().min(2).max(120);
const CommitteeField = z.string().trim().max(20).optional().default('');
const PlayerFields = {
  playerId: PlayerIdField,
  name: NameField,
  committee: CommitteeField,
  guest: z.boolean().optional().default(false),
  session: z.string().max(200).optional(),
};

const SettingsSchema = z.object({
  grade: z.string().max(4),
  gradeTitle: z.string().max(120),
  subjectId: z.string().max(60),
  subjectTitle: z.string().max(120),
  lessonFilter: z.enum(['ALL', 'IMPORTANT']),
  difficulty: z.string().max(20),
  questionCount: z.number().int().min(2).max(40),
  durationMinutes: z.number().min(1).max(120),
  questionSeconds: z.number().int().min(10).max(300),
});

const CreateSchema = z.object({
  action: z.literal('create'),
  ...PlayerFields,
  maxPlayers: z.number().int().min(MIN_PLAYERS).max(MAX_PLAYERS),
  settings: SettingsSchema,
  questions: z.array(z.any()).min(2).max(60),
  requestId: z.string().max(60).optional(),
});

const JoinSchema = z.object({
  action: z.literal('join'),
  ...PlayerFields,
  code: z.string().trim().min(1).max(200),
});

const RoomAuthSchema = z.object({
  action: z.literal('leave'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
});

const ReadySchema = z.object({
  action: z.literal('ready'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
  ready: z.boolean(),
});

const HeartbeatSchema = z.object({
  action: z.literal('heartbeat'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
  answeredCount: z.number().int().min(0).max(200).optional(),
});

const StartSchema = z.object({
  action: z.literal('start'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
});

const KickSchema = z.object({
  action: z.literal('kick'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
  targetId: PlayerIdField,
});

const TransferSchema = z.object({
  action: z.literal('transfer_host'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
  targetId: PlayerIdField,
});

const SettingsUpdateSchema = z.object({
  action: z.literal('update_settings'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
  settings: SettingsSchema.partial(),
});

const CloseSchema = z.object({
  action: z.literal('close'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
});

const SnapshotSchema = z.object({
  action: z.literal('snapshot'),
  code: z.string().trim().min(1).max(20),
  playerId: PlayerIdField.optional(),
});

const InviteSchema = z.object({
  action: z.literal('invite'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
  targets: z
    .array(
      z.object({
        id: PlayerIdField,
        name: NameField,
        committee: CommitteeField,
      })
    )
    .min(1)
    .max(10),
});

const InviteRespondSchema = z.object({
  action: z.literal('invite_respond'),
  playerId: PlayerIdField,
  code: z.string().trim().min(1).max(20),
  inviteId: z.string().min(3).max(80),
  accept: z.boolean(),
});

const InvitesListSchema = z.object({
  action: z.literal('invites'),
  playerId: PlayerIdField,
});

const SubmitSchema = z.object({
  action: z.literal('submit'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
  answers: z.record(z.string(), z.string()),
  withdrawn: z.boolean().optional().default(false),
});

const RematchSchema = z.object({
  action: z.literal('rematch'),
  playerId: PlayerIdField,
  session: z.string().min(10).max(200),
  code: z.string().trim().min(1).max(20),
  questions: z.array(z.any()).min(2).max(60),
  settings: SettingsSchema.partial().optional(),
});

const MyRoomSchema = z.object({
  action: z.literal('my_room'),
  playerId: PlayerIdField,
});

const RequestSchema = z.discriminatedUnion('action', [
  CreateSchema,
  JoinSchema,
  RoomAuthSchema,
  ReadySchema,
  HeartbeatSchema,
  StartSchema,
  KickSchema,
  TransferSchema,
  SettingsUpdateSchema,
  CloseSchema,
  SnapshotSchema,
  InviteSchema,
  InviteRespondSchema,
  InvitesListSchema,
  SubmitSchema,
  MyRoomSchema,
  RematchSchema,
]);

// ---------- grading (same paper rule as the client) ----------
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

function seededShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  const rand = mulberry32(hashSeed(seedStr));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function playerPaper(room: RoomRow, playerId: string): QuestionLike[] {
  const pool = room.questions || [];
  const count = Math.min(room.settings.questionCount || pool.length, pool.length);
  const shuffled = seededShuffle(pool, `${room.code}:${room.round}:${playerId}`);
  return count >= pool.length ? shuffled : shuffled.slice(0, count);
}

// ---------- handlers ----------
async function handleCreate(body: z.infer<typeof CreateSchema>) {
  // Double tap / slow network: the same request id from the same player returns
  // the room that was already created instead of making a second one.
  if (body.requestId) {
    const index = await loadIndex(body.playerId);
    if (index?.code) {
      const existing = await loadRoom(index.code);
      if (
        existing &&
        existing.createRequestId === body.requestId &&
        existing.status !== 'CLOSED' &&
        findPlayer(existing, body.playerId)
      ) {
        return { room: existing, session: findPlayer(existing, body.playerId)?.session || '' };
      }
    }
  }

  const now = Date.now();
  const session = newSession();
  const host: RoomPlayer = {
    id: body.playerId,
    name: body.name,
    committee: body.committee,
    guest: body.guest,
    isHost: true,
    phase: 'WAITING',
    joinedAtMs: now,
    lastSeenMs: now,
    answeredCount: 0,
    score: null,
    maxScore: null,
    durationSeconds: null,
    finishedAtMs: null,
    session,
  };

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = newRoomCode();
    const existing = await loadRoom(code);
    if (existing && existing.status !== 'CLOSED') continue;
    const room: RoomRow = {
      rev: 1,
      code,
      round: 1,
      hostId: host.id,
      status: 'LOBBY',
      maxPlayers: body.maxPlayers,
      settings: body.settings,
      questions: body.questions as QuestionLike[],
      questionStartAtMs: null,
      questionSeconds: body.settings.questionSeconds,
      countdownStartAtMs: null,
      startedAtMs: null,
      endsAtMs: null,
      createdAtMs: now,
      expiresAtMs: now + ROOM_TTL_MS,
      updatedAtMs: now,
      players: [host],
      kicked: [],
      invites: [],
      createRequestId: body.requestId,
    };
    if (await sbInsert(ROOM_PREFIX + code, room, false)) {
      await saveIndex(body.playerId, code);
      return { room, session };
    }
  }
  return { error: 'busy' };
}

function normalizeCode(raw: string): string {
  const digits = String(raw || '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  const link = digits.match(/(\d{6})/);
  return link ? link[1] : '';
}

async function handleJoin(body: z.infer<typeof JoinSchema>) {
  const code = normalizeCode(body.code);
  if (!code) return { error: 'invalid_code' };

  const pre = await loadRoom(code);
  if (!pre) return { error: 'not_found' };
  const nowPre = Date.now();
  if (pre.status === 'CLOSED' || nowPre > pre.expiresAtMs) return { error: 'closed' };
  if (pre.kicked.includes(body.playerId)) return { error: 'kicked' };

  // Already in this room: reconnect in place, never a second seat.
  const mine = findPlayer(pre, body.playerId);
  if (mine) {
    const res = await mutateRoom(code, (room, now) => {
      const me = findPlayer(room, body.playerId);
      if (!me) return { kind: 'error', error: 'not_found' };
      const players: RoomPlayer[] = room.players.map((p) =>
        p.id === body.playerId
          ? { ...p, lastSeenMs: now, phase: (p.phase === 'WITHDRAWN' ? 'WITHDRAWN' : p.phase) as Phase }
          : p
      );
      return { kind: 'ok', next: { ...room, players } };
    });
    if (res.error) return { error: res.error };
    return { room: res.room!, session: mine.session };
  }

  const sameIdentity = pre.players.find(
    (p) => p.name === body.name && p.committee === body.committee && !body.guest
  );
  if (sameIdentity && nowPre - sameIdentity.lastSeenMs < RECONNECT_GRACE_MS) {
    // The seat is still held for the same person: only their own session token
    // can take it back, so nobody steals it by typing the same name.
    if (!body.session || body.session !== sameIdentity.session) {
      return { error: 'duplicate' };
    }
  }

  const res = await mutateRoom(code, (room, now) => {
    if (room.status === 'CLOSED' || now > room.expiresAtMs) return { kind: 'error', error: 'closed' };
    if (room.kicked.includes(body.playerId)) return { kind: 'error', error: 'kicked' };
    const again = findPlayer(room, body.playerId);
    if (again) return { kind: 'noop' };
    if (room.status !== 'LOBBY') return { kind: 'error', error: 'started' };
    const seated = room.players.filter((p) => p.phase !== 'WITHDRAWN');
    if (seated.length >= room.maxPlayers) return { kind: 'error', error: 'full' };

    const player: RoomPlayer = {
      id: body.playerId,
      name: body.name,
      committee: body.committee,
      guest: body.guest,
      isHost: false,
      phase: 'WAITING',
      joinedAtMs: now,
      lastSeenMs: now,
      answeredCount: 0,
      score: null,
      maxScore: null,
      durationSeconds: null,
      finishedAtMs: null,
      session: newSession(),
    };
    return {
      kind: 'ok',
      next: {
        ...room,
        players: [...room.players, player],
        invites: room.invites.map((i) =>
          i.targetId === body.playerId ? { ...i, status: 'joined' as InviteStatus } : i
        ),
      },
    };
  });

  if (res.error) return { error: res.error };
  const room = res.room!;
  const me = findPlayer(room, body.playerId);
  if (!me) return { error: 'busy' };
  await saveIndex(body.playerId, code);
  // Mark the invitation joined only now, after the seat really exists.
  try {
    const inbox = await loadInbox(body.playerId);
    if (inbox.invites.some((i) => i.targetId === body.playerId && i.status !== 'joined')) {
      await writeInbox(
        body.playerId,
        inbox.invites.map((i) =>
          i.targetId === body.playerId ? { ...i, status: 'joined' as InviteStatus } : i
        )
      );
    }
  } catch {
    /* the seat is what matters */
  }
  return { room, session: me.session };
}

async function handleLeave(body: z.infer<typeof RoomAuthSchema>) {
  const res = await mutateRoom(body.code, (room, now) => {
    const me = findPlayer(room, body.playerId);
    if (!me || me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    const inMatch = room.status === 'COUNTDOWN' || room.status === 'PLAYING';
    const remaining = inMatch
      ? room.players.map((p) =>
          p.id === body.playerId
            ? { ...p, phase: 'WITHDRAWN' as Phase, lastSeenMs: 0 }
            : p
        )
      : room.players.filter((p) => p.id !== body.playerId);
    let next: RoomRow = { ...room, players: remaining };
    if (inMatch) {
      const stillIn = next.players.some((p) => p.phase !== 'WITHDRAWN');
      if (!stillIn) next = { ...next, status: 'CLOSED', hostId: '' };
    }
    if (next.status !== 'CLOSED' && !inMatch && next.players.length === 0) {
      next = { ...next, status: 'CLOSED', hostId: '' };
    }
    if (next.status !== 'CLOSED' && room.hostId === body.playerId) {
      next = hostTransfer(next, now);
    }
    return { kind: 'ok', next };
  });
  if (res.error) return { error: res.error };
  await saveIndex(body.playerId, null);
  return { room: res.room! };
}

async function handleReady(body: z.infer<typeof ReadySchema>) {
  const res = await mutateRoom(body.code, (room, now) => {
    const me = findPlayer(room, body.playerId);
    if (!me || me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    if (room.status !== 'LOBBY') return { kind: 'noop' };
    const players = room.players.map((p) =>
      p.id === body.playerId
        ? { ...p, phase: (body.ready ? 'READY' : 'WAITING') as Phase, lastSeenMs: now }
        : p
    );
    return { kind: 'ok', next: { ...room, players } };
  });
  if (res.error) return { error: res.error };
  return { room: res.room! };
}

async function handleHeartbeat(body: z.infer<typeof HeartbeatSchema>) {
  const res = await mutateRoom(body.code, (room, now) => {
    const me = findPlayer(room, body.playerId);
    if (!me) return { kind: 'error', error: 'not_found' };
    if (me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    let next: RoomRow = {
      ...room,
      players: room.players.map((p) =>
        p.id === body.playerId
          ? {
              ...p,
              lastSeenMs: now,
              answeredCount:
                typeof body.answeredCount === 'number' ? body.answeredCount : p.answeredCount,
            }
          : p
      ),
    };
    // Host hand-over when the host has been gone past the grace window.
    const host = next.players.find((p) => p.id === next.hostId);
    if (!host || now - host.lastSeenMs > RECONNECT_GRACE_MS) {
      next = hostTransfer(next, now);
    }
    next = closeIfEmpty(next, now);
    return { kind: 'ok', next };
  });
  if (res.error) return { error: res.error };
  return { room: res.room! };
}

async function handleStart(body: z.infer<typeof StartSchema>) {
  const res = await mutateRoom(body.code, (room, now) => {
    const me = findPlayer(room, body.playerId);
    if (!me || me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    if (room.hostId !== body.playerId) return { kind: 'error', error: 'not_host' };
    if (room.status !== 'LOBBY') return { kind: 'error', error: 'started' };
    const seated = room.players.filter((p) => p.phase !== 'WITHDRAWN');
    if (seated.length < MIN_PLAYERS) return { kind: 'error', error: 'need_players' };
    const offline = seated.filter((p) => now - p.lastSeenMs >= ONLINE_MS);
    if (offline.length) return { kind: 'error', error: 'someone_offline', detail: offline[0].name };
    const notReady = seated.filter((p) => p.phase !== 'READY');
    if (notReady.length) return { kind: 'error', error: 'not_all_ready', detail: notReady[0].name };

    const startedAtMs = now + COUNTDOWN_MS;
    const questionSeconds = Math.max(10, room.questionSeconds || 30);
    return {
      kind: 'ok',
      next: {
        ...room,
        status: 'COUNTDOWN',
        countdownStartAtMs: now,
        startedAtMs,
        questionStartAtMs: startedAtMs,
        endsAtMs: startedAtMs + questionSeconds * 1000 * Math.max(1, room.questions.length),
        invites: room.invites.map((i) => ({ ...i, status: 'expired' as InviteStatus })),
        players: room.players.map((p) => ({
          ...p,
          phase: 'PLAYING' as Phase,
          answeredCount: 0,
          score: null,
          maxScore: null,
          durationSeconds: null,
          finishedAtMs: null,
          answers: {},
        })),
      },
    };
  });
  if (res.error) return { error: res.error, detail: res.detail };
  return { room: res.room! };
}

async function handleKick(body: z.infer<typeof KickSchema>) {
  const res = await mutateRoom(body.code, (room, now) => {
    const me = findPlayer(room, body.playerId);
    if (!me || me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    if (room.hostId !== body.playerId) return { kind: 'error', error: 'not_host' };
    if (room.status !== 'LOBBY') return { kind: 'error', error: 'started' };
    if (body.targetId === body.playerId) return { kind: 'error', error: 'invalid' };
    return {
      kind: 'ok',
      next: {
        ...room,
        kicked: Array.from(new Set([...room.kicked, body.targetId])),
        players: room.players.filter((p) => p.id !== body.targetId),
        invites: room.invites.map((i) =>
          i.targetId === body.targetId ? { ...i, status: 'cancelled' as InviteStatus } : i
        ),
      },
    };
  });
  if (res.error) return { error: res.error };
  return { room: res.room! };
}

async function handleTransfer(body: z.infer<typeof TransferSchema>) {
  const res = await mutateRoom(body.code, (room) => {
    const me = findPlayer(room, body.playerId);
    if (!me || me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    if (room.hostId !== body.playerId) return { kind: 'error', error: 'not_host' };
    if (!findPlayer(room, body.targetId)) return { kind: 'error', error: 'not_found' };
    return {
      kind: 'ok',
      next: {
        ...room,
        hostId: body.targetId,
        players: room.players.map((p) => ({ ...p, isHost: p.id === body.targetId })),
      },
    };
  });
  if (res.error) return { error: res.error };
  return { room: res.room! };
}

async function handleUpdateSettings(body: z.infer<typeof SettingsUpdateSchema>) {
  const res = await mutateRoom(body.code, (room) => {
    const me = findPlayer(room, body.playerId);
    if (!me || me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    if (room.hostId !== body.playerId) return { kind: 'error', error: 'not_host' };
    if (room.status !== 'LOBBY') return { kind: 'error', error: 'started' };
    return {
      kind: 'ok',
      next: { ...room, settings: { ...room.settings, ...body.settings } },
    };
  });
  if (res.error) return { error: res.error };
  return { room: res.room! };
}

async function handleClose(body: z.infer<typeof CloseSchema>) {
  const res = await mutateRoom(body.code, (room) => {
    const me = findPlayer(room, body.playerId);
    if (!me || me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    if (room.hostId !== body.playerId) return { kind: 'error', error: 'not_host' };
    return {
      kind: 'ok',
      next: {
        ...room,
        status: 'CLOSED' as RoomStatus,
        hostId: '',
        invites: room.invites.map((i) => ({ ...i, status: 'cancelled' as InviteStatus })),
      },
    };
  });
  if (res.error) return { error: res.error };
  await saveIndex(body.playerId, null);
  return { room: res.room! };
}

async function handleSnapshot(body: z.infer<typeof SnapshotSchema>) {
  const code = normalizeCode(body.code);
  if (!code) return { error: 'invalid_code' };
  const room = await loadRoom(code);
  if (!room) return { error: 'not_found' };
  const now = Date.now();
  if (room.status === 'CLOSED' || now > room.expiresAtMs) return { room: publicRoom(room, now), closed: true };
  return { room };
}

async function handleInvite(body: z.infer<typeof InviteSchema>) {
  const res = await mutateRoom(body.code, (room, now) => {
    const me = findPlayer(room, body.playerId);
    if (!me || me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    if (room.status !== 'LOBBY') return { kind: 'error', error: 'started' };
    const seated = room.players.filter((p) => p.phase !== 'WITHDRAWN');
    if (seated.length >= room.maxPlayers) return { kind: 'error', error: 'full' };

    const invites = [...room.invites];
    body.targets.forEach((target) => {
      if (target.id === body.playerId) return;
      if (room.players.some((p) => p.id === target.id)) return;
      const live = invites.find(
        (i) =>
          i.targetId === target.id &&
          (i.status === 'sent' || i.status === 'accepted') &&
          i.expiresAtMs > now
      );
      if (live) return; // no duplicate invitations for the same room
      invites.push({
        id: `inv_${crypto.randomBytes(8).toString('hex')}`,
        code: room.code,
        targetId: target.id,
        targetName: target.name,
        targetCommittee: target.committee,
        fromId: body.playerId,
        fromName: me.name,
        status: 'sent',
        createdAtMs: now,
        expiresAtMs: Math.min(now + INVITE_TTL_MS, room.expiresAtMs),
      });
    });
    return { kind: 'ok', next: { ...room, invites } };
  });
  if (res.error) return { error: res.error };
  const room = res.room!;

  // Deliver to each target's inbox (the room row stays the source of truth).
  for (const target of body.targets) {
    try {
      const inbox = await loadInbox(target.id);
      const mine = room.invites.filter((i) => i.targetId === target.id);
      if (!mine.length) continue;
      const mineIds = new Set(mine.map((i) => i.id));
      const merged = [...mine.map((i) => ({ ...i })), ...inbox.invites.filter((i) => !mineIds.has(i.id))];
      await writeInbox(target.id, merged);
    } catch {
      /* the invite is still in the room row */
    }
  }
  return { room };
}

async function handleInviteRespond(body: z.infer<typeof InviteRespondSchema>) {
  const room = await loadRoom(body.code);
  if (!room) return { error: 'not_found' };
  const invite = room.invites.find((i) => i.id === body.inviteId && i.targetId === body.playerId);
  if (!invite) return { error: 'invite_not_found' };
  const now = Date.now();
  if (invite.expiresAtMs < now) return { error: 'invite_expired' };
  if (room.status === 'CLOSED') return { error: 'closed' };

  const status: InviteStatus = body.accept ? 'accepted' : 'declined';
  const res = await mutateRoom(body.code, (current) => ({
    kind: 'ok',
    next: {
      ...current,
      invites: current.invites.map((i) => (i.id === body.inviteId ? { ...i, status } : i)),
    },
  }));
  if (res.error) return { error: res.error };
  try {
    const inbox = await loadInbox(body.playerId);
    await writeInbox(
      body.playerId,
      inbox.invites.map((i) => (i.id === body.inviteId ? { ...i, status } : i))
    );
  } catch {
    /* inbox is a mirror */
  }
  return { room: res.room!, accepted: body.accept };
}

async function handleInvites(body: z.infer<typeof InvitesListSchema>) {
  const inbox = await loadInbox(body.playerId);
  const now = Date.now();
  const out: Array<Record<string, unknown>> = [];
  const roomCache = new Map<string, RoomRow | null>();
  for (const invite of inbox.invites) {
    if (!roomCache.has(invite.code)) roomCache.set(invite.code, await loadRoom(invite.code));
    const room = roomCache.get(invite.code) || null;
    let status: InviteStatus = invite.status;
    if (room) status = inviteStatus(invite, room, now);
    else status = 'cancelled';
    if (status === 'joined' || status === 'declined' || status === 'cancelled') {
      // Keep recent history short: only live invitations are worth listing.
      if (now - invite.createdAtMs > 10 * 60 * 1000) continue;
    }
    out.push({
      ...invite,
      status,
      roomOpen: Boolean(room && room.status === 'LOBBY' && now < room.expiresAtMs),
      fromName: invite.fromName,
      subjectTitle: room?.settings.subjectTitle ?? '',
      gradeTitle: room?.settings.gradeTitle ?? '',
      playerCount: room ? room.players.filter((p) => p.phase !== 'WITHDRAWN').length : 0,
      maxPlayers: room?.maxPlayers ?? 4,
      questionCount: room?.settings.questionCount ?? 0,
    });
  }
  return { invites: out };
}

async function handleSubmit(body: z.infer<typeof SubmitSchema>) {
  const res = await mutateRoom(body.code, (room, now) => {
    const me = findPlayer(room, body.playerId);
    if (!me || me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    if (me.phase === 'FINISHED' || me.phase === 'WITHDRAWN') return { kind: 'noop' };
    const paper = playerPaper(room, body.playerId);
    let score = 0;
    let maxScore = 0;
    paper.forEach((q) => {
      const answer = (body.answers[q.id] || '').trim();
      maxScore += 1;
      if (q.type === 'MCQ' || q.type === 'TF') {
        if (answer && q.correctAnswer && answer === String(q.correctAnswer).trim()) score += 1;
      }
    });
    const startMs = room.startedAtMs || room.createdAtMs;
    const clamped = room.endsAtMs ? Math.min(now, room.endsAtMs) : now;
    return {
      kind: 'ok',
      next: {
        ...room,
        players: room.players.map((p) =>
          p.id === body.playerId
            ? {
                ...p,
                phase: (body.withdrawn ? 'WITHDRAWN' : 'FINISHED') as Phase,
                answers: body.answers,
                answeredCount: Object.values(body.answers).filter(Boolean).length,
                score,
                maxScore,
                durationSeconds: Math.max(1, Math.round((clamped - startMs) / 1000)),
                finishedAtMs: clamped,
                lastSeenMs: now,
              }
            : p
        ),
      },
    };
  });
  if (res.error) return { error: res.error };
  return { room: res.room! };
}

async function handleRematch(body: z.infer<typeof RematchSchema>) {
  const res = await mutateRoom(body.code, (room, now) => {
    const me = findPlayer(room, body.playerId);
    if (!me || me.session !== body.session) return { kind: 'error', error: 'not_yours' };
    if (room.hostId !== body.playerId) return { kind: 'error', error: 'not_host' };
    if (room.status === 'CLOSED') return { kind: 'error', error: 'closed' };
    return {
      kind: 'ok',
      next: {
        ...room,
        round: room.round + 1,
        status: 'LOBBY' as RoomStatus,
        settings: { ...room.settings, ...(body.settings || {}) },
        questions: body.questions as QuestionLike[],
        countdownStartAtMs: null,
        startedAtMs: null,
        endsAtMs: null,
        questionStartAtMs: null,
        expiresAtMs: now + ROOM_TTL_MS,
        invites: [],
        players: room.players
          .filter((p) => p.phase !== 'WITHDRAWN')
          .map((p) => ({
            ...p,
            phase: 'WAITING' as Phase,
            answeredCount: 0,
            score: null,
            maxScore: null,
            durationSeconds: null,
            finishedAtMs: null,
            answers: {},
            lastSeenMs: now,
          })),
      },
    };
  });
  if (res.error) return { error: res.error };
  return { room: res.room! };
}

async function handleMyRoom(body: z.infer<typeof MyRoomSchema>) {
  const index = await loadIndex(body.playerId);
  if (!index?.code) return { code: null };
  const room = await loadRoom(index.code);
  if (!room || room.status === 'CLOSED' || !findPlayer(room, body.playerId)) {
    await saveIndex(body.playerId, null);
    return { code: null };
  }
  return { code: room.code };
}

// ---------- entry ----------
export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(204).end();
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });

  const { url, key } = env();
  if (!url || !key) return res.status(503).json({ ok: false, error: 'room_service_not_configured' });

  let parsed: z.infer<typeof RequestSchema>;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    parsed = RequestSchema.parse(body);
  } catch {
    return res.status(400).json({ ok: false, error: 'invalid' });
  }

  const ip =
    (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  if (rateLimited(`${ip}:${parsed.action}`, parsed.action === 'join' ? 40 : 240, 60_000)) {
    return res.status(429).json({ ok: false, error: 'rate_limited' });
  }

  try {
    let outcome: Record<string, unknown>;
    switch (parsed.action) {
      case 'create': {
        const r = await handleCreate(parsed);
        if ('error' in r && r.error) return res.status(409).json({ ok: false, error: r.error });
        const created = r as { room: RoomRow; session: string };
        return res.status(200).json({
          ok: true,
          room: publicRoom(created.room, Date.now()),
          you: { playerId: parsed.playerId, session: created.session },
          serverTimeMs: Date.now(),
        });
      }
      case 'join': {
        const r = await handleJoin(parsed);
        if (r.error) return res.status(409).json({ ok: false, error: r.error });
        return res.status(200).json({
          ok: true,
          room: publicRoom(r.room!, Date.now()),
          you: { playerId: parsed.playerId, session: r.session },
          serverTimeMs: Date.now(),
        });
      }
      case 'snapshot': {
        const r = await handleSnapshot(parsed);
        if (r.error) return res.status(404).json({ ok: false, error: r.error });
        const room = r.room as RoomRow;
        return res.status(200).json({
          ok: true,
          room: publicRoom(room, Date.now()),
          closed: room.status === 'CLOSED' || Date.now() > room.expiresAtMs,
          serverTimeMs: Date.now(),
        });
      }
      case 'invites': {
        const r = await handleInvites(parsed);
        return res.status(200).json({ ok: true, invites: r.invites, serverTimeMs: Date.now() });
      }
      case 'my_room': {
        const r = await handleMyRoom(parsed);
        return res.status(200).json({ ok: true, code: r.code });
      }
      default: {
        const map: Record<string, (b: any) => Promise<any>> = {
          leave: handleLeave,
          ready: handleReady,
          heartbeat: handleHeartbeat,
          start: handleStart,
          kick: handleKick,
          transfer_host: handleTransfer,
          update_settings: handleUpdateSettings,
          close: handleClose,
          invite: handleInvite,
          invite_respond: handleInviteRespond,
          submit: handleSubmit,
          rematch: handleRematch,
        };
        const fn = map[(parsed as any).action];
        if (!fn) return res.status(400).json({ ok: false, error: 'invalid' });
        outcome = await fn(parsed);
        if (outcome.error) {
          return res.status(409).json({
            ok: false,
            error: outcome.error,
            detail: outcome.detail ?? null,
          });
        }
        const room = outcome.room as RoomRow;
        return res.status(200).json({
          ok: true,
          room: room ? publicRoom(room, Date.now()) : null,
          accepted: outcome.accepted ?? null,
          serverTimeMs: Date.now(),
        });
      }
    }
  } catch (error) {
    console.error('room api failed', error);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
}
