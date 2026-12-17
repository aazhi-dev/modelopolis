import { describe, expect, it, vi } from 'vitest';
import {
  OPENROUTER_CACHE_KEY,
  catalogStats,
  loadFallbackCatalog,
  loadOpenRouterCatalog,
  normalizeProvider,
  parseOpenRouterModel,
  parseOpenRouterModels,
  providerFamily,
  searchModels,
  type OpenRouterRawModel,
} from './openrouter';
import { serializeEnvelope, type CacheStorage } from './cache';

function memoryStorage(): CacheStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const rawModel: OpenRouterRawModel = {
  id: 'anthropic/claude-sonnet-4',
  name: 'Anthropic: Claude Sonnet 4',
  created: 1_750_000_000,
  context_length: 200_000,
  architecture: { modality: 'text+image->text', input_modalities: ['text', 'image'] },
  pricing: { prompt: '0.000003', completion: '0.000015' },
  supported_parameters: ['tools', 'reasoning', 'temperature'],
};

describe('parseOpenRouterModel', () => {
  const nowMs = 1_780_000_000_000;

  it('extracts id,name,provider,per-million prices,ctx,tools,vision,reasoning,created', () => {
    const m = parseOpenRouterModel(rawModel, nowMs);
    expect(m).toEqual({
      id: 'anthropic/claude-sonnet-4',
      name: 'Anthropic: Claude Sonnet 4',
      provider: 'anthropic',
      promptPricePerM: 3,
      completionPricePerM: 15,
      contextLength: 200_000,
      supportsTools: true,
      supportsVision: true,
      supportsReasoning: true,
      created: 1_750_000_000,
      deprecated: false,
      isFree: false,
    });
  });

  it('converts string micro-dollar pricing to $/1M', () => {
    const m = parseOpenRouterModel(
      { id: 'x/y', pricing: { prompt: '0.0000005', completion: '0.000002' } },
      nowMs,
    );
    expect(m?.promptPricePerM).toBe(0.5);
    expect(m?.completionPricePerM).toBe(2);
  });

  it('marks :free models as free and zero-priced models as free', () => {
    expect(parseOpenRouterModel({ id: 'a/b:free' }, nowMs)?.isFree).toBe(true);
    expect(parseOpenRouterModel({ id: 'a/b', pricing: { prompt: '0', completion: '0' } }, nowMs)?.isFree).toBe(true);
    expect(
      parseOpenRouterModel({ id: 'a/b', pricing: { prompt: '0', completion: '0', request: '0.1' } }, nowMs)?.isFree,
    ).toBe(false);
  });

  it('flags expired models as deprecated and future expiry as not deprecated', () => {
    expect(
      parseOpenRouterModel({ id: 'a/old', expiration_date: '2026-01-01' }, nowMs)?.deprecated,
    ).toBe(true);
    expect(
      parseOpenRouterModel({ id: 'a/new', expiration_date: '2029-01-01' }, nowMs)?.deprecated,
    ).toBe(false);
    expect(
      parseOpenRouterModel({ id: 'a/epoch', expiration_date: 1_000_000_000 }, nowMs)?.deprecated,
    ).toBe(true);
  });

  it('detects vision via modality string when input_modalities is absent', () => {
    const m = parseOpenRouterModel(
      { id: 'a/v', architecture: { modality: 'text+image->text' } },
      nowMs,
    );
    expect(m?.supportsVision).toBe(true);
    expect(parseOpenRouterModel({ id: 'a/t', architecture: { modality: 'text->text' } }, nowMs)?.supportsVision).toBe(
      false,
    );
  });

  it('returns null for malformed input and purges ~ prefixes in provider', () => {
    expect(parseOpenRouterModel({} as OpenRouterRawModel, nowMs)).toBeNull();
    expect(parseOpenRouterModel({ id: '   ' }, nowMs)).toBeNull();
    expect(parseOpenRouterModel({ id: '~google/gemma' }, nowMs)?.provider).toBe('google');
  });
});

describe('provider helpers', () => {
  it('normalizes providers and maps families', () => {
    expect(normalizeProvider('~Meta-Llama/llama-3')).toBe('meta-llama');
    expect(providerFamily('meta-llama/llama-3')).toBe('meta');
    expect(providerFamily('mistralai/mistral-large')).toBe('mistralai');
    expect(providerFamily('qwen/qwen3')).toBe('qwen');
    expect(providerFamily('anthropic/claude')).toBe('anthropic');
    expect(providerFamily('z-ai/glm')).toBe('other');
  });
});

describe('parseOpenRouterModels', () => {
  it('dedupes ids and requires a data array', () => {
    const models = parseOpenRouterModels({ data: [rawModel, rawModel] }, 1_780_000_000_000);
    expect(models).toHaveLength(1);
    expect(() => parseOpenRouterModels({ nope: [] })).toThrow();
  });
});

describe('bundled static fallback snapshot', () => {
  it('contains a compact multi-provider catalog with feature coverage', () => {
    const catalog = loadFallbackCatalog(1_780_000_000_000);
    expect(catalog.source).toBe('fallback');
    expect(catalog.models.length).toBeGreaterThanOrEqual(30);
    expect(catalog.totalCount).toBe(catalog.models.length);
    const stats = catalogStats(catalog.models);
    for (const fam of ['anthropic', 'openai', 'google', 'deepseek', 'qwen', 'meta', 'mistralai']) {
      expect(catalog.models.some((m) => providerFamily(m.id) === fam)).toBe(true);
    }
    expect(stats.free).toBeGreaterThan(0);
    expect(stats.vision).toBeGreaterThan(0);
    expect(stats.reasoning).toBeGreaterThan(0);
    expect(stats.tools).toBeGreaterThan(0);
    expect(stats.providers).toBeGreaterThan(7);
    for (const m of catalog.models) {
      expect(m.id).toMatch(/^[^/]+\/[^/]+/);
      expect(m.promptPricePerM).toBeGreaterThanOrEqual(0);
      expect(m.completionPricePerM).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(m.contextLength)).toBe(true);
      expect(typeof m.name).toBe('string');
    }
  });
});

describe('loadOpenRouterCatalog', () => {
  const okPayload = {
    data: [
      rawModel,
      { id: 'openai/gpt-5', name: 'OpenAI: GPT-5', context_length: 128000, pricing: { prompt: '0.00001', completion: '0.00003' } },
    ],
  };

  it('parses a live catalog and persists it to the 12h cache', async () => {
    const storage = memoryStorage();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(okPayload), { status: 200 }));
    const now = () => 1_780_000_000_000;
    const first = await loadOpenRouterCatalog({ storage, cacheApi: null, fetchImpl, now });
    expect(first.source).toBe('live');
    expect(first.models).toHaveLength(2);
    expect(first.totalCount).toBe(2);

    const second = await loadOpenRouterCatalog({ storage, cacheApi: null, fetchImpl, now });
    expect(second.source).toBe('live');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(storage.data.has(OPENROUTER_CACHE_KEY)).toBe(true);
  });

  it('refetches on Force Refresh', async () => {
    const storage = memoryStorage();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(okPayload), { status: 200 }));
    const now = () => 1_780_000_000_000;
    await loadOpenRouterCatalog({ storage, cacheApi: null, fetchImpl, now });
    await loadOpenRouterCatalog({ storage, cacheApi: null, fetchImpl, now, force: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('falls back to the bundled snapshot JSON when the network fails', async () => {
    const storage = memoryStorage();
    const fetchImpl = vi.fn(async () => {
      throw new Error('network down');
    });
    const catalog = await loadOpenRouterCatalog({
      storage,
      cacheApi: null,
      fetchImpl,
      now: () => 1_780_000_000_000,
    });
    expect(catalog.source).toBe('fallback');
    expect(catalog.models.length).toBeGreaterThanOrEqual(30);
  });

  it('falls back when the upstream returns a non-OK response', async () => {
    const storage = memoryStorage();
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 503 }));
    const catalog = await loadOpenRouterCatalog({ storage, cacheApi: null, fetchImpl });
    expect(catalog.source).toBe('fallback');
    expect(catalog.models.length).toBeGreaterThan(0);
  });

  it('throws on failure when fallbackOnError is disabled', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 500 }));
    await expect(
      loadOpenRouterCatalog({ storage: memoryStorage(), cacheApi: null, fetchImpl, fallbackOnError: false }),
    ).rejects.toThrow('OpenRouter request failed: 500');
  });

  it('uses a stale cache entry instead of the static fallback when refetch fails after 12h', async () => {
    const storage = memoryStorage();
    storage.setItem(
      OPENROUTER_CACHE_KEY,
      serializeEnvelope([rawModel].map((m) => parseOpenRouterModel(m, 0)!), 1000, 'live'),
    );
    const fetchImpl = vi.fn(async () => {
      throw new Error('offline');
    });
    const catalog = await loadOpenRouterCatalog({
      storage,
      cacheApi: null,
      fetchImpl,
      now: () => 1000 + 43200 * 1000 + 1,
    });
    expect(catalog.source).toBe('live');
    expect(catalog.models).toHaveLength(1);
  });
});

describe('searchModels', () => {
  it('matches id, name, provider case-insensitively', () => {
    const models = parseOpenRouterModels(
      {
        data: [
          rawModel,
          { id: 'openai/gpt-5', name: 'OpenAI: GPT-5' },
        ],
      },
      1_780_000_000_000,
    );
    expect(searchModels(models, 'CLAUDE')).toHaveLength(1);
    expect(searchModels(models, 'openai')).toHaveLength(1);
    expect(searchModels(models, '  ')).toHaveLength(2);
  });
});
