import { ChallengeRoom } from '../types';

/**
 * Client for the server-authoritative room API (/api/room).
 *
 * Every room mutation goes through here. The browser never writes a room row,
 * so two players acting at the same moment can no longer overwrite each other:
 * the server applies one mutation at a time with a compare-and-set and answers
 * with the room as it really is now.
 *
 * localStorage keeps only (a) this player's seat token and (b) a display cache.
 * Neither is ever the source of truth for an online room.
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
  room?: ChallengeRoom & { invites?: unknown };
  you?: RoomSeat;
  invites?: Array<Record<string, unknown>>;
  code?: string | null;
  closed?: boolean;
  accepted?: boolean | null;
  serverTimeMs?: number;
}

export class RoomApiError extends Error {
  code: string;
  detail?: string;
  constructor(code: string, detail?: string) {
    super(code);
    this.code = code;
    this.detail = detail;
  }
}

export async function roomApi(payload: Record<string, unknown>): Promise<RoomApiResponse> {
  let res: Response;
  try {
    res = await fetch('/api/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });
  } catch {
    throw new RoomApiError('offline');
  }
  let data: RoomApiResponse;
  try {
    data = (await res.json()) as RoomApiResponse;
  } catch {
    throw new RoomApiError('server_error');
  }
  if (!res.ok || !data.ok) {
    throw new RoomApiError(data.error || 'server_error', data.detail ?? undefined);
  }
  return data;
}
