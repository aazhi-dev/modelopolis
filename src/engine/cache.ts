export const CACHE_TTL_SECONDS = 12 * 60 * 60;
export const CACHE_TTL_MS = CACHE_TTL_SECONDS * 1000;

export type FreshnessKind = 'live' | 'cached' | 'demo';

export interface FreshnessBadge {
  kind: FreshnessKind;
  label: string;
  ageSeconds: number | null;
  stale: boolean;
}

export interface CacheEnvelope<T = unknown> {
  value: T;
  fetchedAt: number;
  source: 'live' | 'demo';
}

export interface CacheStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CacheApiLike {
  match(request: RequestInfo | URL): Promise<Response | undefined>;
  put(request: RequestInfo | URL, response: Response): Promise<void>;
  delete(request: RequestInfo | URL): Promise<boolean>;
}

export type Fetcher<T> = (opts: { force: boolean }) => Promise<T>;

export interface CacheOptions {
  ttlSeconds?: number;
  now?: () => number;
  storage?: CacheStorage | null;
  cacheApi?: CacheApiLike | null;
  origin?: string;
}

export interface ReadResult<T> {
  value: T;
  fetchedAt: number;
  ageSeconds: number;
  fresh: boolean;
  stale: boolean;
  source: 'cache' | 'store' | 'network' | 'fallback';
}

export function getDefaultStorage(): CacheStorage | null {
  try {
    const g = globalThis as { localStorage?: CacheStorage };
    return g.localStorage ?? null;
  } catch {
    return null;
  }
}

export function getDefaultCacheApi(): CacheApiLike | null {
  try {
    const c = (globalThis as { caches?: { default?: CacheApiLike } }).caches;
    return c?.default ?? null;
  } catch {
    return null;
  }
}

export function isFresh(fetchedAt: number, nowMs: number, ttlMs = CACHE_TTL_MS): boolean {
  return nowMs - fetchedAt < ttlMs;
}

export function formatAge(ageSeconds: number): string {
  if (!Number.isFinite(ageSeconds) || ageSeconds < 0) return '0m ago';
  if (ageSeconds < 60) return `${Math.floor(ageSeconds)}s ago`;
  if (ageSeconds < 3600) return `${Math.floor(ageSeconds / 60)}m ago`;
  if (ageSeconds < 86400) return `${Math.floor(ageSeconds / 3600)}h ago`;
  return `${Math.floor(ageSeconds / 86400)}d ago`;
}

export function freshnessBadge(
  state: { source: 'live' | 'demo'; fetchedAt: number } | null,
  nowMs: number = Date.now(),
  ttlMs = CACHE_TTL_MS,
): FreshnessBadge {
  if (!state) {
    return { kind: 'demo', label: 'Demo Fallback', ageSeconds: null, stale: true };
  }
  if (state.source === 'demo') {
    return { kind: 'demo', label: 'Demo Fallback', ageSeconds: null, stale: true };
  }
  const ageSeconds = Math.max(0, Math.floor((nowMs - state.fetchedAt) / 1000));
  if (isFresh(state.fetchedAt, nowMs, ttlMs)) {
    return { kind: 'live', label: 'Live', ageSeconds, stale: false };
  }
  return {
    kind: 'cached',
    label: `Cached ${formatAge(ageSeconds)}`,
    ageSeconds,
    stale: true,
  };
}

export function serializeEnvelope<T>(value: T, fetchedAt: number, source: 'live' | 'demo'): string {
  return JSON.stringify({ value, fetchedAt, source } satisfies CacheEnvelope<T>);
}

export function parseEnvelope<T>(raw: string | null): CacheEnvelope<T> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CacheEnvelope<T>>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.fetchedAt !== 'number' ||
      !Number.isFinite(parsed.fetchedAt) ||
      (parsed.source !== 'live' && parsed.source !== 'demo') ||
      parsed.value === undefined
    ) {
      return null;
    }
    return { value: parsed.value as T, fetchedAt: parsed.fetchedAt, source: parsed.source };
  } catch {
    return null;
  }
}

function cacheRequest(origin: string, key: string): Request {
  return new Request(new URL(`/__cache/${encodeURIComponent(key)}`, origin).toString(), {
    method: 'GET',
  });
}

export async function readCacheEntry<T>(
  key: string,
  options: CacheOptions = {},
): Promise<CacheEnvelope<T> | null> {
  const storage = options.storage === undefined ? getDefaultStorage() : options.storage;
  if (storage) {
    const local = parseEnvelope<T>(storage.getItem(key));
    if (local) return local;
  }
  const cacheApi = options.cacheApi === undefined ? getDefaultCacheApi() : options.cacheApi;
  if (cacheApi) {
    const origin = options.origin ?? 'https://modelopolis.local';
    try {
      const res = await cacheApi.match(cacheRequest(origin, key));
      if (res) {
        const text = await res.text();
        const parsed = parseEnvelope<T>(text);
        if (parsed) return parsed;
      }
    } catch {
      // Cache API unavailable (private mode / non-secure context): fall through.
    }
  }
  return null;
}

export async function writeCacheEntry<T>(
  key: string,
  envelope: CacheEnvelope<T>,
  options: CacheOptions = {},
): Promise<void> {
  const storage = options.storage === undefined ? getDefaultStorage() : options.storage;
  const body = serializeEnvelope(envelope.value, envelope.fetchedAt, envelope.source);
  if (storage) {
    try {
      storage.setItem(key, body);
    } catch {
      // Quota exceeded: ignore local persistence failure.
    }
  }
  const cacheApi = options.cacheApi === undefined ? getDefaultCacheApi() : options.cacheApi;
  if (cacheApi) {
    const origin = options.origin ?? 'https://modelopolis.local';
    try {
      const req = cacheRequest(origin, key);
      await cacheApi.delete(req);
      await cacheApi.put(
        req,
        new Response(body, {
          headers: { 'content-type': 'application/json', 'x-cached-at': String(envelope.fetchedAt) },
        }),
      );
    } catch {
      // Cache API unavailable: ignore.
    }
  }
}

export async function clearCacheEntry(key: string, options: CacheOptions = {}): Promise<void> {
  const storage = options.storage === undefined ? getDefaultStorage() : options.storage;
  try {
    storage?.removeItem(key);
  } catch {
    // ignore
  }
  const cacheApi = options.cacheApi === undefined ? getDefaultCacheApi() : options.cacheApi;
  if (cacheApi) {
    const origin = options.origin ?? 'https://modelopolis.local';
    try {
      await cacheApi.delete(cacheRequest(origin, key));
    } catch {
      // ignore
    }
  }
}

/**
 * 12h TTL cached fetch with Force Refresh. A fresh entry is served from storage
 * without invoking `fetcher`; a stale/missing entry (or `force: true`) refetches.
 * If the fetcher throws and a stale on-disk entry exists, the stale value is
 * returned with `stale: true` so the UI can show "Cached Xh ago" instead of a blank.
 */
export async function withCache<T>(
  key: string,
  fetcher: Fetcher<T>,
  options: CacheOptions & { force?: boolean } = {},
): Promise<ReadResult<T>> {
  const now = options.now ?? Date.now;
  const ttlMs = (options.ttlSeconds ?? CACHE_TTL_SECONDS) * 1000;
  const nowMs = now();
  const force = options.force === true;

  const cached = await readCacheEntry<T>(key, options);
  if (cached && !force && cached.source === 'live' && isFresh(cached.fetchedAt, nowMs, ttlMs)) {
    return {
      value: cached.value,
      fetchedAt: cached.fetchedAt,
      ageSeconds: Math.max(0, Math.floor((nowMs - cached.fetchedAt) / 1000)),
      fresh: true,
      stale: false,
      source: 'cache',
    };
  }

  try {
    const value = await fetcher({ force });
    const envelope: CacheEnvelope<T> = { value, fetchedAt: now(), source: 'live' };
    await writeCacheEntry(key, envelope, options);
    return {
      value,
      fetchedAt: envelope.fetchedAt,
      ageSeconds: 0,
      fresh: true,
      stale: false,
      source: 'network',
    };
  } catch (err) {
    if (cached) {
      return {
        value: cached.value,
        fetchedAt: cached.fetchedAt,
        ageSeconds: Math.max(0, Math.floor((nowMs - cached.fetchedAt) / 1000)),
        fresh: false,
        stale: true,
        source: cached.source === 'demo' ? 'fallback' : 'cache',
      };
    }
    throw err;
  }
}
