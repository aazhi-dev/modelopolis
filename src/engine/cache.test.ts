import { describe, expect, it, vi } from 'vitest';
import {
  CACHE_TTL_MS,
  CACHE_TTL_SECONDS,
  clearCacheEntry,
  formatAge,
  freshnessBadge,
  isFresh,
  parseEnvelope,
  serializeEnvelope,
  withCache,
  type CacheApiLike,
  type CacheStorage,
} from './cache';

function memoryStorage(): CacheStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function memoryCacheApi(): CacheApiLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    match: async (req) => {
      const key = String(req);
      const body = store.get(key);
      return body === undefined ? undefined : new Response(body);
    },
    put: async (req, res) => {
      store.set(String(req), await res.text());
    },
    delete: async (req) => store.delete(String(req)),
  };
}

describe('cache TTL constants', () => {
  it('uses a 12 hour TTL', () => {
    expect(CACHE_TTL_SECONDS).toBe(43200);
    expect(CACHE_TTL_MS).toBe(43200 * 1000);
  });

  it('isFresh reflects the 12h boundary', () => {
    const t0 = 1_000_000;
    expect(isFresh(t0, t0 + CACHE_TTL_MS - 1)).toBe(true);
    expect(isFresh(t0, t0 + CACHE_TTL_MS)).toBe(false);
    expect(isFresh(t0, t0 + CACHE_TTL_MS + 5)).toBe(false);
  });
});

describe('freshness badge', () => {
  const t0 = 1_700_000_000_000;
  it('shows Live for a fresh live snapshot', () => {
    const badge = freshnessBadge({ source: 'live', fetchedAt: t0 }, t0 + 60_000);
    expect(badge).toMatchObject({ kind: 'live', label: 'Live', stale: false, ageSeconds: 60 });
  });

  it('shows Cached Xh ago past 12h', () => {
    const badge = freshnessBadge({ source: 'live', fetchedAt: t0 }, t0 + 13 * 3600 * 1000);
    expect(badge.kind).toBe('cached');
    expect(badge.stale).toBe(true);
    expect(badge.label).toBe('Cached 13h ago');
  });

  it('shows Demo Fallback when no live data', () => {
    expect(freshnessBadge(null, t0).label).toBe('Demo Fallback');
    expect(freshnessBadge({ source: 'demo', fetchedAt: t0 }, t0).label).toBe('Demo Fallback');
  });

  it('formats ages across units', () => {
    expect(formatAge(12)).toBe('12s ago');
    expect(formatAge(120)).toBe('2m ago');
    expect(formatAge(7200)).toBe('2h ago');
    expect(formatAge(172800)).toBe('2d ago');
  });
});

describe('envelope serialization', () => {
  it('round-trips and rejects malformed payloads', () => {
    const raw = serializeEnvelope({ a: 1 }, 1234, 'live');
    expect(parseEnvelope<{ a: number }>(raw)).toEqual({ value: { a: 1 }, fetchedAt: 1234, source: 'live' });
    expect(parseEnvelope('not json')).toBeNull();
    expect(parseEnvelope('{"value":1}')).toBeNull();
    expect(parseEnvelope('{"value":1,"fetchedAt":"x","source":"live"}')).toBeNull();
    expect(parseEnvelope('{"value":1,"fetchedAt":1,"source":"other"}')).toBeNull();
  });
});

describe('withCache', () => {
  it('serves a fresh entry without calling the fetcher', async () => {
    const storage = memoryStorage();
    const cacheApi = memoryCacheApi();
    let now = 1_700_000_000_000;
    const fetcher = vi.fn(async () => ({ n: 1 }));
    const first = await withCache('k', fetcher, { storage, cacheApi, now: () => now });
    expect(first.source).toBe('network');
    expect(fetcher).toHaveBeenCalledTimes(1);

    now += 3600 * 1000;
    const second = await withCache('k', fetcher, { storage, cacheApi, now: () => now });
    expect(second.source).toBe('cache');
    expect(second.fresh).toBe(true);
    expect(second.value).toEqual({ n: 1 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(cacheApi.store.size).toBe(1);
  });

  it('refetches once the entry is older than 12h', async () => {
    const storage = memoryStorage();
    const cacheApi = memoryCacheApi();
    let now = 1_700_000_000_000;
    let calls = 0;
    const fetcher = async () => ({ n: ++calls });
    await withCache('k', fetcher, { storage, cacheApi, now: () => now });
    now += CACHE_TTL_MS + 1;
    const res = await withCache('k', fetcher, { storage, cacheApi, now: () => now });
    expect(res.source).toBe('network');
    expect(res.value).toEqual({ n: 2 });
    expect(calls).toBe(2);
  });

  it('Force Refresh bypasses a fresh cache entry', async () => {
    const storage = memoryStorage();
    let now = 1_700_000_000_000;
    let calls = 0;
    const fetcher = vi.fn(async () => ({ n: ++calls }));
    await withCache('k', fetcher, { storage, now: () => now });
    const forced = await withCache('k', fetcher, { storage, now: () => now, force: true });
    expect(forced.source).toBe('network');
    expect(forced.value).toEqual({ n: 2 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('falls back to stale data when refetch fails', async () => {
    const storage = memoryStorage();
    let now = 1_700_000_000_000;
    await withCache('k', async () => ({ n: 1 }), { storage, now: () => now });
    now += CACHE_TTL_MS + 10;
    const res = await withCache(
      'k',
      async () => {
        throw new Error('offline');
      },
      { storage, now: () => now },
    );
    expect(res.source).toBe('cache');
    expect(res.stale).toBe(true);
    expect(res.fresh).toBe(false);
    expect(res.value).toEqual({ n: 1 });
  });

  it('rethrows when fetch fails and nothing is cached', async () => {
    await expect(
      withCache('missing', async () => {
        throw new Error('boom');
      }, { storage: memoryStorage(), cacheApi: null }),
    ).rejects.toThrow('boom');
  });

  it('reads from Cache API when localStorage is empty', async () => {
    const cacheApi = memoryCacheApi();
    const now = 1_700_000_000_000;
    await withCache('k', async () => ({ from: 'api' }), { storage: null, cacheApi, now: () => now });
    const res = await withCache('other-writer', async () => ({ from: 'api' }), {
      storage: null,
      cacheApi,
      now: () => now + 1000,
    });
    expect(res.source).toBe('cache');
  });

  it('ignores Cache API failures and still works with localStorage', async () => {
    const broken: CacheApiLike = {
      match: async () => {
        throw new Error('no caches');
      },
      put: async () => {
        throw new Error('no caches');
      },
      delete: async () => {
        throw new Error('no caches');
      },
    };
    const storage = memoryStorage();
    const now = 1_700_000_000_000;
    const res = await withCache('k', async () => 42, { storage, cacheApi: broken, now: () => now });
    expect(res.value).toBe(42);
    await clearCacheEntry('k', { storage, cacheApi: broken });
    expect(storage.data.size).toBe(0);
  });

  it('survives localStorage quota errors', async () => {
    const throwing: CacheStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('nope');
      },
    };
    const res = await withCache('k', async () => 'ok', { storage: throwing, cacheApi: null, now: () => 1000 });
    expect(res.value).toBe('ok');
    await clearCacheEntry('k', { storage: throwing, cacheApi: null });
  });

  it('treats demo-sourced cache entries as never fresh', async () => {
    const storage = memoryStorage();
    storage.setItem(
      'k',
      serializeEnvelope({ demo: true }, 1000, 'demo'),
    );
    let called = 0;
    const res = await withCache('k', async () => ({ demo: false, n: ++called }), {
      storage,
      cacheApi: null,
      now: () => 2000,
    });
    expect(res.source).toBe('network');
    expect(res.value).toEqual({ demo: false, n: 1 });
  });
});
