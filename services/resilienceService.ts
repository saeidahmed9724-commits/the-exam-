const CACHE_DB_NAME = 'ExamCommunityAppCacheDB';
const CACHE_STORE = 'kv';

// ---------- 1. Exponential Backoff Retry ----------
export async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 2,
  baseDelayMs = 450
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((res) => setTimeout(res, delay));
      }
    }
  }
  throw lastErr;
}

// ---------- 2. In-Memory Query Deduplication & TTL Cache ----------
interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}
const memCache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

export async function cachedQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = 30000
): Promise<T> {
  const now = Date.now();
  const hit = memCache.get(key) as CacheEntry<T> | undefined;
  if (hit && hit.expiresAt > now) {
    return hit.data;
  }

  const running = inFlight.get(key) as Promise<T> | undefined;
  if (running) return running;

  const p = fetcher()
    .then((data) => {
      memCache.set(key, { data, expiresAt: Date.now() + ttlMs });
      inFlight.delete(key);
      return data;
    })
    .catch((err) => {
      inFlight.delete(key);
      throw err;
    });

  inFlight.set(key, p);
  return p;
}

export function invalidateQueryCache(prefix?: string): void {
  if (!prefix) {
    memCache.clear();
    return;
  }
  for (const k of memCache.keys()) {
    if (k.startsWith(prefix)) memCache.delete(k);
  }
}

// ---------- 3. IndexedDB Storage for Large Payloads (Question Bank, Blobs) ----------
function openAppCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(CACHE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CACHE_STORE)) {
        db.createObjectStore(CACHE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGetJson<T>(key: string): Promise<T | null> {
  try {
    if (typeof indexedDB === 'undefined') return null;
    const db = await openAppCacheDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(CACHE_STORE, 'readonly');
      const req = tx.objectStore(CACHE_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function idbSetJson(key: string, value: unknown): Promise<void> {
  try {
    if (typeof indexedDB === 'undefined') return;
    const db = await openAppCacheDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CACHE_STORE, 'readwrite');
      tx.objectStore(CACHE_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    /* ignore */
  }
}

// ---------- 4. Safe Client Error Monitoring Hook ----------
export function reportClientError(context: string, err: unknown): void {
  const safeMsg = err instanceof Error ? err.message : String(err);
  if ((import.meta as any).env?.DEV) {
    console.warn(`[ErrorMonitor:${context}]`, safeMsg);
  }
  // Future optional Sentry hook: window.__EXAM_SENTRY__?.captureException(err)
}
