import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SNAPSHOT_CACHE_KEY,
  SNAPSHOT_TTL_SECONDS,
  buildSnapshot,
  findLeakedSecret,
  onRequestGet,
  type KVNamespaceLike,
  type SnapshotEnv,
} from '../../functions/api/snapshot';
import {
  applyStagger,
  buildStaggerUpdate,
  onRequestPost,
  parseStaggerRequest,
} from '../../functions/api/stagger';

function memoryKv(): KVNamespaceLike & { store: Map<string, string>; puts: number[] } {
  const store = new Map<string, string>();
  const puts: number[] = [];
  return {
    store,
    puts,
    get: async (key) => store.get(key) ?? null,
    put: async (key, value, opts) => {
      store.set(key, value);
      puts.push(opts?.expirationTtl ?? 0);
    },
  };
}

function snapshotRequest(query = ''): Request {
  return new Request(`https://modelopolis.pages.dev/api/snapshot${query}`);
}

const VALID_OR = {
  data: [
    {
      id: 'anthropic/claude-sonnet-4',
      name: 'Anthropic: Claude Sonnet 4',
      context_length: 200000,
      pricing: { prompt: '0.000003', completion: '0.000015' },
      supported_parameters: ['tools', 'reasoning'],
      architecture: { modality: 'text+image->text', input_modalities: ['text', 'image'] },
    },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('snapshot function', () => {
  it('never sends upstream secrets to the client', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.includes('openrouter.ai')) return new Response(JSON.stringify(VALID_OR), { status: 200 });
      if (url.includes('saeyon.example')) {
        // Malicious/buggy upstream echoes the Authorization header into the body.
        return new Response(JSON.stringify({ leaked: 'saeyon-secret-token-123' }), { status: 200 });
      }
      return new Response(JSON.stringify({ result: [] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const env: SnapshotEnv = {
      SAEYON_API_TOKEN: 'saeyon-secret-token-123',
      SAEYON_BASE_URL: 'https://saeyon.example',
      CLOUDFLARE_API_TOKEN: 'cf-secret-token-456',
      CLOUDFLARE_ACCOUNT_ID: 'acct-1',
      AWS_ACCESS_KEY_ID: 'AKIASECRETKEY',
      AWS_SECRET_ACCESS_KEY: 'aws-secret-value-789',
      AWS_REGION: 'ap-south-1',
      OPENROUTER_API_KEY: 'or-secret-key-abc',
    };

    const res = await onRequestGet({ request: snapshotRequest(), env, params: {}, next: async () => new Response(), waitUntil: () => {} });
    const text = await res.text();
    expect(res.status).toBe(502);
    expect(text).not.toContain('saeyon-secret-token-123');
    expect(text).not.toContain('cf-secret-token-456');
    expect(text).not.toContain('aws-secret-value-789');
    expect(text).not.toContain('or-secret-key-abc');
    expect(text).not.toContain('AKIASECRETKEY');
  });

  it('builds a live snapshot with server-side Saeyon/CF creds and strips secrets from body', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.includes('openrouter.ai')) return new Response(JSON.stringify(VALID_OR), { status: 200 });
      if (url.includes('saeyon.example/api/config/agents')) return new Response(JSON.stringify({ agents: ['planner'] }), { status: 200 });
      if (url.includes('saeyon.example/api/assistant/schedules')) return new Response(JSON.stringify({ schedules: [] }), { status: 200 });
      if (url.includes('saeyon.example/api/budget')) return new Response(JSON.stringify({ spend: 12.5 }), { status: 200 });
      if (url.includes('api.cloudflare.com/client/v4/zones')) {
        return new Response(JSON.stringify({ result: [{ name: 'aazhi.dev', plan: { name: 'Free Website' } }] }), { status: 200 });
      }
      if (url.includes('/workers/scripts')) return new Response(JSON.stringify({ result: [{ id: 'saeyon-orchestrator' }] }), { status: 200 });
      if (url.includes('/pages/projects')) return new Response(JSON.stringify({ result: [{ name: 'modelopolis' }] }), { status: 200 });
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const env: SnapshotEnv = {
      SAEYON_API_TOKEN: 'saeyon-secret-token-123',
      SAEYON_BASE_URL: 'https://saeyon.example/',
      CLOUDFLARE_API_TOKEN: 'cf-secret-token-456',
      CLOUDFLARE_ACCOUNT_ID: 'acct-1',
    };
    const snapshot = await buildSnapshot(env, { now: 1_780_000_000_000 });
    expect(snapshot.openrouter.source).toBe('live');
    expect(snapshot.openrouter.totalCount).toBe(1);
    expect(snapshot.saeyon.source).toBe('live');
    expect(snapshot.cloudflare.source).toBe('live');
    expect(snapshot.cloudflare.inputs).toMatchObject({
      zones: [{ name: 'aazhi.dev', plan: 'free' }],
      workers: [{ name: 'saeyon-orchestrator', dailyRequests: 0 }],
      pages: [{ name: 'modelopolis', monthlyBuilds: 0 }],
    });
    expect(snapshot.aws.source).toBe('demo');
    expect(snapshot.costs.totalMonthlyUsd).toBeGreaterThan(0);
    expect(findLeakedSecret(snapshot, env)).toBeNull();

    // Credentials are only used server-side in Authorization headers, never returned.
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain('saeyon-secret-token-123');
    expect(serialized).not.toContain('cf-secret-token-456');
    const authHeaders = fetchMock.mock.calls
      .map(([, init]) => (init?.headers as Record<string, string> | undefined)?.authorization)
      .filter(Boolean);
    expect(authHeaders).toContain('Bearer saeyon-secret-token-123');
    expect(authHeaders).toContain('Bearer cf-secret-token-456');
  });

  it('falls back to Sample Telemetry + fallback catalog when no creds are configured', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('down', { status: 503 })),
    );
    const snapshot = await buildSnapshot({}, { now: 1_780_000_000_000 });
    expect(snapshot.openrouter.source).toBe('fallback');
    expect(snapshot.openrouter.models.length).toBeGreaterThanOrEqual(30);
    expect(snapshot.saeyon.source).toBe('demo');
    expect(snapshot.cloudflare.source).toBe('demo');
    expect(snapshot.aws.source).toBe('demo');
    expect(snapshot.cloudflare.estimate.monthlyUsd).toBe(0);
    expect(snapshot.costs.totalMonthlyUsd).toBeGreaterThan(0);
  });

  it('caches in KV for 12h and rebuilds when stale or force=1', async () => {
    const kv = memoryKv();
    let openrouterCalls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes('openrouter.ai')) {
          openrouterCalls += 1;
          return new Response(JSON.stringify(VALID_OR), { status: 200 });
        }
        return new Response('{}', { status: 404 });
      }),
    );
    const env: SnapshotEnv = { MODELOPOLIS_CACHE: kv };
    const t0 = 1_780_000_000_000;
    await buildSnapshot(env, { now: t0 });
    expect(kv.puts).toEqual([SNAPSHOT_TTL_SECONDS]);
    expect(SNAPSHOT_TTL_SECONDS).toBe(43200);

    await buildSnapshot(env, { now: t0 + 3600 * 1000 });
    expect(openrouterCalls).toBe(1);

    await buildSnapshot(env, { now: t0 + SNAPSHOT_TTL_SECONDS * 1000 + 1 });
    expect(openrouterCalls).toBe(2);

    await buildSnapshot(env, { now: t0 + SNAPSHOT_TTL_SECONDS * 1000 + 2, force: true });
    expect(openrouterCalls).toBe(3);
  });

  it('onRequestGet honors force query param and returns cached snapshot metadata', async () => {
    const kv = memoryKv();
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes('openrouter.ai')) {
          calls += 1;
          return new Response(JSON.stringify(VALID_OR), { status: 200 });
        }
        return new Response('{}', { status: 404 });
      }),
    );
    const env: SnapshotEnv = { MODELOPOLIS_CACHE: kv };
    const ctx = (req: Request) => ({ request: req, env, params: {}, next: async () => new Response(), waitUntil: () => {} });

    const first = await onRequestGet(ctx(snapshotRequest()));
    const body = (await first.json()) as { ok: boolean; ttlSeconds: number; snapshot: { openrouter: { totalCount: number } } };
    expect(first.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.ttlSeconds).toBe(43200);
    expect(body.snapshot.openrouter.totalCount).toBe(1);

    await onRequestGet(ctx(snapshotRequest()));
    expect(calls).toBe(1);

    await onRequestGet(ctx(snapshotRequest('?force=1')));
    expect(calls).toBe(2);
    expect(kv.store.has(SNAPSHOT_CACHE_KEY)).toBe(true);
  });

  it('recovers from corrupt KV cache entries', async () => {
    const kv = memoryKv();
    kv.store.set(SNAPSHOT_CACHE_KEY, 'not-json');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes('openrouter.ai') ? new Response(JSON.stringify(VALID_OR), { status: 200 }) : new Response('{}', { status: 404 }),
      ),
    );
    const snapshot = await buildSnapshot({ MODELOPOLIS_CACHE: kv }, { now: 1_780_000_000_000 });
    expect(snapshot.openrouter.totalCount).toBe(1);
  });
});

describe('stagger function', () => {
  it('validates the request shape', () => {
    expect(parseStaggerRequest(null)).toBeNull();
    expect(parseStaggerRequest({})).toBeNull();
    expect(parseStaggerRequest({ shifts: [] })).toBeNull();
    expect(parseStaggerRequest({ shifts: [{ scheduleId: '', shiftMinutes: 15 }] })).toBeNull();
    expect(parseStaggerRequest({ shifts: [{ scheduleId: 's1', shiftMinutes: '15' }] })).toBeNull();
    expect(parseStaggerRequest({ shifts: [{ scheduleId: 's1', shiftMinutes: 15, weekday: 9 }] })).toBeNull();
    expect(parseStaggerRequest({ shifts: [{ scheduleId: 's1', shiftMinutes: 100000 }] })).toBeNull();
    expect(parseStaggerRequest({ shifts: [{ scheduleId: 's1', shiftMinutes: 15, weekday: 2 }] })).toEqual({
      shifts: [{ scheduleId: 's1', shiftMinutes: 15, weekday: 2 }],
    });
  });

  it('keeps simulator-only mode when Saeyon creds are unset (no outbound calls)', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    const { status, body } = await applyStagger(
      { shifts: [{ scheduleId: 's1', shiftMinutes: 15 }] },
      {},
      fetchImpl as unknown as typeof fetch,
    );
    expect(status).toBe(200);
    expect(body).toMatchObject({ ok: true, simulatorOnly: true, applied: false });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('applies shifts via PUT /api/assistant/schedules/{id} with the Bearer token', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const env = { SAEYON_API_TOKEN: 'server-side-token', SAEYON_BASE_URL: 'https://saeyon.example/' };
    const { status, body } = await applyStagger(
      { shifts: [{ scheduleId: 'sched 1', shiftMinutes: 30, weekday: 3 }] },
      env,
      fetchImpl as unknown as typeof fetch,
    );
    expect(status).toBe(200);
    expect(body).toMatchObject({ ok: true, simulatorOnly: false, applied: true });
    expect(JSON.stringify(body)).not.toContain('server-side-token');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://saeyon.example/api/assistant/schedules/sched%201');
    expect(init.method).toBe('PUT');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer server-side-token');
    expect(JSON.parse(init.body as string)).toEqual({ shiftMinutes: 30, weekday: 3 });
  });

  it('buildStaggerUpdate only forwards shift fields', () => {
    expect(buildStaggerUpdate({ scheduleId: 's', shiftMinutes: -15 })).toEqual({ shiftMinutes: -15 });
    expect(buildStaggerUpdate({ scheduleId: 's', shiftMinutes: 15, weekday: 0 })).toEqual({
      shiftMinutes: 15,
      weekday: 0,
    });
  });

  it('reports upstream failures without leaking the token', async () => {
    const fetchImpl = vi.fn(async () => new Response('denied', { status: 403 }));
    const env = { SAEYON_API_TOKEN: 'server-side-token', SAEYON_BASE_URL: 'https://saeyon.example' };
    const { status, body } = await applyStagger(
      { shifts: [{ scheduleId: 's1', shiftMinutes: 15 }] },
      env,
      fetchImpl as unknown as typeof fetch,
    );
    expect(status).toBe(502);
    expect(body).toMatchObject({ ok: false, simulatorOnly: false });
    expect(JSON.stringify(body)).not.toContain('server-side-token');
  });

  it('onRequestPost rejects bad JSON/shape and accepts valid shifts', async () => {
    const ctx = (req: Request, env: SnapshotEnv = {}) => ({
      request: req,
      env,
      params: {},
      next: async () => new Response(),
      waitUntil: () => {},
    });
    const badJson = await onRequestPost(
      ctx(new Request('https://modelopolis.pages.dev/api/stagger', { method: 'POST', body: 'not-json' })),
    );
    expect(badJson.status).toBe(400);
    const badShape = await onRequestPost(
      ctx(new Request('https://modelopolis.pages.dev/api/stagger', { method: 'POST', body: JSON.stringify({ shifts: [] }) })),
    );
    expect(badShape.status).toBe(400);

    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    const ok = await onRequestPost(
      ctx(
        new Request('https://modelopolis.pages.dev/api/stagger', {
          method: 'POST',
          body: JSON.stringify({ shifts: [{ scheduleId: 's1', shiftMinutes: 15 }] }),
        }),
      ),
    );
    const body = (await ok.json()) as { ok: boolean; simulatorOnly: boolean };
    expect(ok.status).toBe(200);
    expect(body).toMatchObject({ ok: true, simulatorOnly: true });
  });
});
