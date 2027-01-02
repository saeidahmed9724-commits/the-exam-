import { ChallengeRoom } from '../types';
import { supabase, supabaseEnabled } from './supabaseService';

/**
 * Client for the room engine.
 *
 * Every room mutation is one call to public.room_apply() in Postgres, which
 * reads the room row with SELECT ... FOR UPDATE and applies the change there.
 * The database serialises concurrent players, so the browser never does
 * read-modify-write on a room and two players acting at the same instant can
 * no longer erase each other.
 *
 * localStorage keeps only this player's seat token and a display cache; neither
 * is ever the source of truth for an online room.
 */
export type RoomAction =
  | 'create'
  | 'join'
  | 'leave'
  | 'ready'
  | 'heartbeat'
  | 'start'
  | 'kick'
  | 'transfer_host'
  | 'update_settings'
  | 'close'
  | 'snapshot'
  | 'invite'
  | 'invite_respond'
  | 'invites'
  | 'submit'
  | 'my_room'
  | 'rematch';

export interface RoomSeat {
  playerId: string;
  session: string;
}

const SEAT_PREFIX = 'exam_room_seat_v2::';
const CACHE_PREFIX = 'exam_room_cache_v2::';
const GUEST_ID_KEY = 'exam_room_guest_id_v1';

export function saveSeat(code: string, seat: RoomSeat): void {
  try {
    localStorage.setItem(`${SEAT_PREFIX}${code}`, JSON.stringify(seat));
  } catch {
    /* ignore */
  }
}

export function loadSeat(code: string): RoomSeat | null {
  try {
    const raw = localStorage.getItem(`${SEAT_PREFIX}${code}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoomSeat;
    if (!parsed?.playerId || !parsed?.session) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSeat(code: string): void {
  try {
    localStorage.removeItem(`${SEAT_PREFIX}${code}`);
  } catch {
    /* ignore */
  }
}

export function cacheRoom(room: ChallengeRoom | null): void {
  try {
    if (!room) return;
    localStorage.setItem(`${CACHE_PREFIX}${room.code}`, JSON.stringify(room));
  } catch {
    /* ignore */
  }
}

export function readCachedRoom(code: string): ChallengeRoom | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${code}`);
    return raw ? (JSON.parse(raw) as ChallengeRoom) : null;
  } catch {
    return null;
  }
}

/** A stable id for a guest seat on this device (registered students use their profile key). */
export function guestPlayerId(): string {
  try {
    const existing = localStorage.getItem(GUEST_ID_KEY);
    if (existing) return existing;
    const rand =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : Math.random().toString(36).slice(2, 18);
    const id = `guest_${rand}`;
    localStorage.setItem(GUEST_ID_KEY, id);
    return id;
  } catch {
    return `guest_${Math.random().toString(36).slice(2, 18)}`;
  }
}

export interface RoomApiResponse {
  ok: boolean;
  error?: string;
  detail?: string | null;
  room?: ChallengeRoom;
  you?: RoomSeat;
  invites?: Array<Record<string, unknown>>;
  code?: string | null;
  accepted?: boolean | null;
}

export class RoomApiError extends Error {
  code: string;
  detail?: string;
  /** Extra fields the engine returned with the error (e.g. the other room). */
  extra?: Record<string, unknown>;
  constructor(code: string, detail?: string, extra?: Record<string, unknown>) {
    super(code);
    this.code = code;
    this.detail = detail;
    this.extra = extra;
  }
}

/**
 * A request that never comes back is what froze the challenge screen on weak
 * mobile networks: the poll kept firing, requests piled up on the same
 * connection pool, and the UI waited on a promise that would never settle.
 * Every call now gives up after ROOM_API_TIMEOUT_MS and reports a plain
 * "offline" error the screen can recover from.
 */
const ROOM_API_TIMEOUT_MS = 9000;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new RoomApiError('offline', 'timeout')), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export async function roomApi(payload: Record<string, unknown>): Promise<RoomApiResponse> {
  if (!supabaseEnabled || !supabase) throw new RoomApiError('offline');
  const { action, ...rest } = payload as { action: string } & Record<string, unknown>;
  let data: unknown;
  try {
    const result = await withTimeout(
      Promise.resolve(supabase.rpc('room_apply', { p_action: action, p_payload: rest }) as unknown as Promise<{
        data: unknown;
        error: { message?: string } | null;
      }>),
      ROOM_API_TIMEOUT_MS
    );
    if (result.error) {
      const message = String(result.error.message || '');
      const offline = /fetch|network|timeout|Failed/i.test(message);
      throw new RoomApiError(offline ? 'offline' : 'server_error', message.slice(0, 160));
    }
    data = result.data;
  } catch (error) {
    if (error instanceof RoomApiError) throw error;
    throw new RoomApiError('offline');
  }
  const res = (data || {}) as RoomApiResponse & Record<string, unknown>;
  if (!res.ok) {
    throw new RoomApiError(res.error || 'server_error', res.detail ?? undefined, res);
  }
  return res;
}


/**
 * Closes rooms nobody is sitting in any more. Called from the challenge hub and
 * from the room screen so a dead room never keeps showing as active.
 */
export async function sweepDeadRooms(): Promise<number> {
  if (!supabaseEnabled || !supabase) return 0;
  try {
    const { data, error } = await withTimeout(
      Promise.resolve(supabase.rpc('room_gc') as unknown as Promise<{ data: unknown; error: unknown }>),
      ROOM_API_TIMEOUT_MS
    );
    if (error) return 0;
    return typeof data === 'number' ? data : 0;
  } catch {
    return 0;
  }
}
