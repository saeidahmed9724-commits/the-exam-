import { supabase, supabaseEnabled } from './supabaseService';
import { buildProfileKey } from './profileService';

/**
 * Looking a student up by name only.
 *
 * Students register with a name + committee number, and that row (under the
 * public-writable `student_profile::` prefix) is the directory. Typing a
 * committee number to add a friend was the hard part, so this searches the
 * names and returns the matches with their committee attached: pick the right
 * person from the list instead of remembering their number.
 */
export interface StudentSearchHit {
  name: string;
  committee: string;
  profileKey: string;
}

/** Arabic-tolerant normalization: hamza/alef forms, ya/alef maqsura, tashkeel. */
export function normalizeArabicName(raw: string): string {
  return (raw || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىي]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isSearchableCommittee(committee: string): boolean {
  const n = Number(String(committee || '').trim());
  return Number.isFinite(n) && n >= 1 && n <= 26;
}

interface DirectoryRow {
  name: string;
  committee: string;
}

const CACHE_TTL_MS = 60_000;
let directoryCache: { at: number; rows: DirectoryRow[] } | null = null;

async function loadDirectory(): Promise<DirectoryRow[]> {
  if (directoryCache && Date.now() - directoryCache.at < CACHE_TTL_MS) {
    return directoryCache.rows;
  }
  if (!supabaseEnabled || !supabase) return [];
  const rows: DirectoryRow[] = [];
  try {
    const { data, error } = await supabase
      .from('app_state')
      .select('key, name:value->>name, committee:value->>committee')
      .like('key', 'student_profile::%')
      .limit(2000);
    if (!error && Array.isArray(data)) {
      data.forEach((row: any) => {
        const name = typeof row?.name === 'string' ? row.name : '';
        const committee = typeof row?.committee === 'string' ? row.committee : '';
        if (name) rows.push({ name, committee });
      });
    }
  } catch {
    /* fall through to the plain select below */
  }
  if (rows.length === 0) {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('key, value')
        .like('key', 'student_profile::%')
        .limit(1000);
      if (!error && Array.isArray(data)) {
        data.forEach((row: any) => {
          const value = row?.value || {};
          const name = typeof value?.name === 'string' ? value.name : '';
          const committee = typeof value?.committee === 'string' ? value.committee : '';
          if (name) rows.push({ name, committee });
        });
      }
    } catch {
      /* offline: no directory */
    }
  }
  directoryCache = { at: Date.now(), rows };
  return rows;
}

/** Students whose name contains what was typed. Exact-prefix matches come first. */
export async function searchStudentsByName(
  rawQuery: string,
  opts: { excludeProfileKey?: string; limit?: number } = {}
): Promise<StudentSearchHit[]> {
  const query = normalizeArabicName(rawQuery);
  const limit = opts.limit ?? 8;
  if (query.length < 2) return [];

  const rows = await loadDirectory();
  const seen = new Set<string>();
  const hits: { hit: StudentSearchHit; starts: boolean }[] = [];

  rows.forEach((row) => {
    const norm = normalizeArabicName(row.name);
    if (!norm || !norm.includes(query)) return;
    const committee = String(row.committee || '').trim();
    const profileKey = buildProfileKey(row.name, committee);
    if (opts.excludeProfileKey && profileKey === opts.excludeProfileKey) return;
    if (seen.has(profileKey)) return;
    seen.add(profileKey);
    hits.push({
      hit: { name: row.name.trim(), committee, profileKey },
      starts: norm.startsWith(query),
    });
  });

  hits.sort((a, b) => {
    if (a.starts !== b.starts) return a.starts ? -1 : 1;
    return a.hit.name.length - b.hit.name.length;
  });

  return hits.slice(0, limit).map((h) => h.hit);
}

/** True when the number is a real committee (1..26) and not a guest token. */
export function isRealCommittee(committee: string): boolean {
  return isSearchableCommittee(committee);
}
