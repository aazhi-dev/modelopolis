import {
  loadFallbackCatalog,
  parseOpenRouterModels,
  type OpenRouterCatalogModel,
} from '../../src/engine/openrouter';
import {
  estimateInfraCost,
  SAMPLE_AWS_INPUTS,
  SAMPLE_CLOUDFLARE_INPUTS,
  type AwsInputs,
  type CloudflareInputs,
} from '../../src/engine/infraCosts';

export interface SnapshotEnv {
  SAEYON_API_TOKEN?: string;
  SAEYON_BASE_URL?: string;
  CLOUDFLARE_API_TOKEN?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  AWS_ACCESS_KEY_ID?: string;
  AWS_SECRET_ACCESS_KEY?: string;
  AWS_REGION?: string;
  OPENROUTER_API_KEY?: string;
  MODELOPOLIS_CACHE?: KVNamespaceLike;
}

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
}

export const SNAPSHOT_TTL_SECONDS = 43200;
export const SNAPSHOT_CACHE_KEY = 'snapshot:v1';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/models';

/** Realistic sample fleet shown when Saeyon credentials are unset. */
export const SAMPLE_SAEYON = {
  agents: {
    planner: { model: 'anthropic/claude-sonnet-4', tier: 'planner' },
    tiers: {
      routine: { primary: 'deepseek/deepseek-chat', fallbacks: ['qwen/qwen-2.5-72b-instruct', 'meta-llama/llama-3.3-70b-instruct'] },
      standard: { primary: 'anthropic/claude-sonnet-4', fallbacks: ['openai/gpt-4o', 'google/gemini-2.5-pro'] },
      complex: { primary: 'anthropic/claude-opus-4', fallbacks: ['openai/gpt-5', 'google/gemini-2.5-pro'] },
    },
    savedModels: ['anthropic/claude-sonnet-4', 'deepseek/deepseek-chat', 'qwen/qwen-2.5-72b-instruct'],
  },
  schedules: [
    { id: 'sample-gmail', name: 'Mail Triage (2 Boxes)', cadence: 'Daily 08:30' },
    { id: 'sample-morning', name: 'Morning Brief', cadence: 'Daily 08:40' },
    { id: 'sample-news', name: 'News & Reddit Digest', cadence: 'Daily 07:00' },
    { id: 'sample-or', name: 'OpenRouter Watch (S3)', cadence: 'Daily 09:00' },
  ],
  budget: { monthlyLimitUsd: 50, spendUsd: 12.4, currency: 'USD' },
  backlog: {
    maxParallelWorkers: 3,
    plannerActive: false,
    queues: {
      ready: [],
      in_progress: [],
      needs_review: [],
      done: [
        { key: 'modelopolis__007', title: 'Live snapshot & HUD telemetry', roleTier: 'standard', modelId: 'anthropic/claude-sonnet-4', status: 'done' },
        { key: 'modelopolis__006', title: 'Cost estimator & gauges', roleTier: 'standard', modelId: 'anthropic/claude-sonnet-4', status: 'done' },
        { key: 'modelopolis__005', title: 'Three.js 3D campus renderer', roleTier: 'complex', modelId: 'anthropic/claude-opus-4', status: 'done' },
        { key: 'modelopolis__004', title: 'Schedule collision engine', roleTier: 'standard', modelId: 'anthropic/claude-sonnet-4', status: 'done' },
        { key: 'modelopolis__003', title: 'Deterministic layout engine', roleTier: 'standard', modelId: 'anthropic/claude-sonnet-4', status: 'done' },
        { key: 'modelopolis__002', title: 'OpenRouter 12h cache engine', roleTier: 'routine', modelId: 'deepseek/deepseek-chat', status: 'done' },
        { key: 'modelopolis__001', title: 'Modelopolis core setup', roleTier: 'routine', modelId: 'deepseek/deepseek-chat', status: 'done' },
      ],
      failed: [],
    },
  },
  kaavalan: {
    enabled: true,
    status: 'healthy',
    lastCheckSummary: 'All queues clean; 0 stale tasks',
  },
};

interface CacheEntry {
  snapshot: CitySnapshot;
  cachedAt: number;
}

export interface CitySnapshot {
  generatedAt: number;
  cachedAt: number;
  freshness: { source: 'live' | 'demo'; stale: boolean };
  openrouter: {
    source: 'live' | 'fallback';
    totalCount: number;
    models: OpenRouterCatalogModel[];
  };
  saeyon: {
    source: 'live' | 'demo';
    agents: unknown;
    schedules: unknown;
    budget: unknown;
    backlog?: unknown;
    kaavalan?: unknown;
  };
  cloudflare: {
    source: 'live' | 'demo';
    inputs: CloudflareInputs;
    estimate: ReturnType<typeof estimateInfraCost>['cloudflare'];
  };
  aws: {
    source: 'live' | 'demo';
    inputs: AwsInputs;
    estimate: ReturnType<typeof estimateInfraCost>['aws'];
  };
  costs: { totalMonthlyUsd: number };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`upstream ${res.status} for ${url}`);
  return res.json();
}

async function fetchOpenRouter(env: SnapshotEnv): Promise<CitySnapshot['openrouter']> {
  try {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (env.OPENROUTER_API_KEY) headers.authorization = `Bearer ${env.OPENROUTER_API_KEY}`;
    const payload = await fetchJson(OPENROUTER_URL, { headers });
    const models = parseOpenRouterModels(payload);
    if (models.length === 0) throw new Error('empty catalog');
    return { source: 'live', totalCount: models.length, models };
  } catch {
    const fallback = loadFallbackCatalog();
    return { source: 'fallback', totalCount: fallback.totalCount, models: fallback.models };
  }
}

async function fetchSaeyon(env: SnapshotEnv): Promise<CitySnapshot['saeyon']> {
  if (!env.SAEYON_API_TOKEN || !env.SAEYON_BASE_URL) {
    return { source: 'demo', ...SAMPLE_SAEYON };
  }
  const base = env.SAEYON_BASE_URL.replace(/\/$/, '');
  const headers = { authorization: `Bearer ${env.SAEYON_API_TOKEN}`, accept: 'application/json' };
  const [agents, schedules, budget, backlog, kaavalan] = await Promise.all([
    fetchJson(`${base}/api/config/agents`, { headers }).catch(() => null),
    fetchJson(`${base}/api/assistant/schedules`, { headers }).catch(() => null),
    fetchJson(`${base}/api/budget`, { headers }).catch(() => null),
    fetchJson(`${base}/api/backlog`, { headers }).catch(() => null),
    fetchJson(`${base}/api/assistant/kaavalan`, { headers }).catch(() => null),
  ]);
  const anyLive = agents !== null || schedules !== null || budget !== null || backlog !== null || kaavalan !== null;
  return { source: anyLive ? 'live' : 'demo', agents, schedules, budget, backlog, kaavalan };
}

async function fetchCloudflare(env: SnapshotEnv): Promise<CitySnapshot['cloudflare']> {
  const sample = (): CitySnapshot['cloudflare'] => ({
    source: 'demo',
    inputs: SAMPLE_CLOUDFLARE_INPUTS,
    estimate: estimateInfraCost(SAMPLE_CLOUDFLARE_INPUTS, {}).cloudflare,
  });
  if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) return sample();
  try {
    const headers = { authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}` };
    const base = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}`;
    const zonesPayload = (await fetchJson('https://api.cloudflare.com/client/v4/zones?per_page=50', {
      headers,
    })) as { result?: Array<{ name: string; plan?: { name?: string } }> };
    const workersPayload = (await fetchJson(`${base}/workers/scripts`, { headers })) as {
      result?: Array<{ id: string }>;
    };
    const pagesPayload = (await fetchJson(`${base}/pages/projects`, { headers })) as {
      result?: Array<{ name: string }>;
    };
    const inputs: CloudflareInputs = {
      zones: (zonesPayload.result ?? []).map((z) => {
        const plan = (z.plan?.name ?? 'free').toLowerCase();
        const normalized = plan === 'pro' || plan === 'business' || plan === 'enterprise' ? plan : 'free';
        return { name: z.name, plan: normalized };
      }),
      workers: (workersPayload.result ?? []).map((w) => ({ name: w.id, dailyRequests: 0 })),
      pages: (pagesPayload.result ?? []).map((p) => ({ name: p.name, monthlyBuilds: 0 })),
      d1: [],
      r2: [],
    };
    return { source: 'live', inputs, estimate: estimateInfraCost(inputs, {}).cloudflare };
  } catch {
    return sample();
  }
}

function fetchAws(env: SnapshotEnv): CitySnapshot['aws'] {
  // Edge-side AWS inventory (SigV4 signed ECS/RDS/EC2/S3/Secrets calls) is out of scope;
  // the estimator runs over sample telemetry while AWS creds remain server-side only.
  void Boolean(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_REGION);
  return {
    source: 'demo',
    inputs: SAMPLE_AWS_INPUTS,
    estimate: estimateInfraCost({}, SAMPLE_AWS_INPUTS).aws,
  };
}

export async function buildSnapshot(
  env: SnapshotEnv,
  opts: { force?: boolean; now?: number } = {},
): Promise<CitySnapshot> {
  const now = opts.now ?? Date.now();
  const nowSec = Math.floor(now / 1000);
  if (!opts.force && env.MODELOPOLIS_CACHE) {
    try {
      const raw = await env.MODELOPOLIS_CACHE.get(SNAPSHOT_CACHE_KEY);
      if (raw) {
        const entry = JSON.parse(raw) as CacheEntry;
        if (
          entry &&
          typeof entry.cachedAt === 'number' &&
          nowSec - entry.cachedAt >= 0 &&
          nowSec - entry.cachedAt < SNAPSHOT_TTL_SECONDS
        ) {
          return {
            ...entry.snapshot,
            cachedAt: entry.cachedAt,
            freshness: { source: entry.snapshot.freshness.source, stale: false },
          };
        }
      }
    } catch {
      // Corrupt cache entry: rebuild from upstream.
    }
  }

  const [openrouter, saeyon, cloudflare, aws] = await Promise.all([
    fetchOpenRouter(env),
    fetchSaeyon(env),
    fetchCloudflare(env),
    Promise.resolve(fetchAws(env)),
  ]);

  const snapshot: CitySnapshot = {
    generatedAt: now,
    cachedAt: nowSec,
    freshness: { source: 'live', stale: false },
    openrouter,
    saeyon,
    cloudflare,
    aws,
    costs: {
      totalMonthlyUsd:
        Math.round((cloudflare.estimate.monthlyUsd + aws.estimate.monthlyUsd) * 100) / 100,
    },
  };

  if (env.MODELOPOLIS_CACHE) {
    try {
      await env.MODELOPOLIS_CACHE.put(
        SNAPSHOT_CACHE_KEY,
        JSON.stringify({ snapshot, cachedAt: nowSec } satisfies CacheEntry),
        { expirationTtl: SNAPSHOT_TTL_SECONDS },
      );
    } catch {
      // KV write failure must not fail the response.
    }
  }
  return snapshot;
}

const SECRET_ENV_KEYS = [
  'SAEYON_API_TOKEN',
  'CLOUDFLARE_API_TOKEN',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_ACCESS_KEY_ID',
  'OPENROUTER_API_KEY',
] as const;

/** Defense-in-depth: never let an upstream secret value appear in the response body. */
export function findLeakedSecret(body: unknown, env: SnapshotEnv): string | null {
  const text = JSON.stringify(body);
  for (const key of SECRET_ENV_KEYS) {
    const value = env[key];
    if (typeof value === 'string' && value.length >= 6 && text.includes(value)) return key;
  }
  return null;
}

export const onRequestGet: PagesFunction<SnapshotEnv> = async ({ request, env }) => {
  const url = new URL(request.url);
  const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
  try {
    const snapshot = await buildSnapshot(env, { force });
    const leaked = findLeakedSecret(snapshot, env);
    if (leaked) return json({ ok: false, error: 'snapshot_unavailable' }, 502);
    return json({
      ok: true,
      cachedAt: snapshot.cachedAt,
      ttlSeconds: SNAPSHOT_TTL_SECONDS,
      snapshot,
    });
  } catch {
    return json({ ok: false, error: 'snapshot_unavailable' }, 502);
  }
};
