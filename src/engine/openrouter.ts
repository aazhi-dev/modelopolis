import fallbackSnapshot from './openrouterFallback.json';
import { withCache, type CacheOptions, type CacheStorage, type CacheApiLike } from './cache';

export const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
export const OPENROUTER_CACHE_KEY = 'modelopolis:openrouter:v1';
export const PROVIDER_FAMILIES = [
  'anthropic',
  'openai',
  'google',
  'deepseek',
  'qwen',
  'meta',
  'mistralai',
  'other',
] as const;
export type ProviderFamily = (typeof PROVIDER_FAMILIES)[number];

export interface OpenRouterRawModel {
  id: string;
  name?: string;
  created?: number;
  context_length?: number;
  expiration_date?: string | number | null;
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  pricing?: {
    prompt?: string | number | null;
    completion?: string | number | null;
    request?: string | number | null;
  };
  supported_parameters?: string[];
}

export interface OpenRouterCatalogModel {
  id: string;
  name: string;
  provider: string;
  promptPricePerM: number;
  completionPricePerM: number;
  contextLength: number;
  supportsTools: boolean;
  supportsVision: boolean;
  supportsReasoning: boolean;
  created: number;
  deprecated: boolean;
  isFree: boolean;
}

export interface OpenRouterCatalog {
  models: OpenRouterCatalogModel[];
  fetchedAt: number;
  source: 'live' | 'fallback';
  totalCount: number;
}

export interface FallbackSnapshot {
  version: number;
  source: string;
  capturedAt: string;
  models: OpenRouterCatalogModel[];
}

function toPerMillion(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 1e6 * 1e4) / 1e4;
}

function toPositiveInt(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

function isDeprecated(expiration: string | number | null | undefined, nowSec: number): boolean {
  if (expiration === null || expiration === undefined || expiration === '') return false;
  if (typeof expiration === 'number') return expiration > 0 && expiration <= nowSec;
  const numeric = Number(expiration);
  if (Number.isFinite(numeric) && numeric > 0) return numeric <= nowSec;
  const parsed = Date.parse(expiration);
  if (Number.isNaN(parsed)) return false;
  return parsed / 1000 <= nowSec;
}

export function normalizeProvider(id: string): string {
  const raw = id.split('/')[0] ?? '';
  return raw.replace(/^~/, '').toLowerCase();
}

export function providerFamily(idOrProvider: string): ProviderFamily {
  const provider = idOrProvider.includes('/')
    ? normalizeProvider(idOrProvider)
    : idOrProvider.replace(/^~/, '').toLowerCase();
  if (provider.startsWith('meta')) return 'meta';
  if (provider.startsWith('mistral')) return 'mistralai';
  if (provider.startsWith('qwen') || provider.startsWith('alibaba')) return 'qwen';
  if ((PROVIDER_FAMILIES as readonly string[]).includes(provider)) {
    return provider as ProviderFamily;
  }
  return 'other';
}

export function isFreeModel(model: Pick<OpenRouterRawModel, 'id' | 'pricing'>): boolean {
  if (model.id.endsWith(':free')) return true;
  const prompt = toPerMillion(model.pricing?.prompt);
  const completion = toPerMillion(model.pricing?.completion);
  return prompt === 0 && completion === 0 && !(Number(model.pricing?.request ?? 0) > 0);
}

export function parseOpenRouterModel(
  raw: OpenRouterRawModel,
  nowMs: number = Date.now(),
): OpenRouterCatalogModel | null {
  if (!raw || typeof raw.id !== 'string' || raw.id.trim() === '') return null;
  const id = raw.id.trim();
  const params = new Set(raw.supported_parameters ?? []);
  const inputModalities = new Set(raw.architecture?.input_modalities ?? []);
  const modality = raw.architecture?.modality ?? '';
  const supportsVision =
    inputModalities.has('image') || /(^|->|\+)image->|\+image/.test(modality) || /(^|[+])image->/.test(modality);
  return {
    id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id,
    provider: normalizeProvider(id),
    promptPricePerM: toPerMillion(raw.pricing?.prompt),
    completionPricePerM: toPerMillion(raw.pricing?.completion),
    contextLength: toPositiveInt(raw.context_length),
    supportsTools: params.has('tools'),
    supportsVision,
    supportsReasoning: params.has('reasoning') || params.has('include_reasoning'),
    created: toPositiveInt(raw.created),
    deprecated: isDeprecated(raw.expiration_date, Math.floor(nowMs / 1000)),
    isFree: isFreeModel(raw),
  };
}

export function parseOpenRouterModels(
  payload: unknown,
  nowMs: number = Date.now(),
): OpenRouterCatalogModel[] {
  const data =
    payload && typeof payload === 'object' && 'data' in payload
      ? (payload as { data?: unknown }).data
      : payload;
  if (!Array.isArray(data)) {
    throw new Error('OpenRouter payload must contain a data array');
  }
  const seen = new Set<string>();
  const models: OpenRouterCatalogModel[] = [];
  for (const raw of data) {
    const parsed = parseOpenRouterModel(raw as OpenRouterRawModel, nowMs);
    if (parsed && !seen.has(parsed.id)) {
      seen.add(parsed.id);
      models.push(parsed);
    }
  }
  return models;
}

export function loadFallbackCatalog(nowMs: number = Date.now()): OpenRouterCatalog {
  const snapshot = fallbackSnapshot as FallbackSnapshot;
  return {
    models: snapshot.models,
    fetchedAt: nowMs,
    source: 'fallback',
    totalCount: snapshot.models.length,
  };
}

export interface FetchOpenRouterOptions {
  endpoint?: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export async function fetchOpenRouterCatalog(
  options: FetchOpenRouterOptions = {},
): Promise<OpenRouterCatalog> {
  const endpoint = options.endpoint ?? OPENROUTER_MODELS_URL;
  const fetchImpl = options.fetchImpl ?? fetch;
  const res = await fetchImpl(endpoint, {
    headers: { accept: 'application/json' },
    signal: options.signal,
  });
  if (!res.ok) {
    throw new Error(`OpenRouter request failed: ${res.status}`);
  }
  const payload = (await res.json()) as unknown;
  const models = parseOpenRouterModels(payload);
  if (models.length === 0) {
    throw new Error('OpenRouter returned an empty model catalog');
  }
  return {
    models,
    fetchedAt: Date.now(),
    source: 'live',
    totalCount: models.length,
  };
}

export interface CachedOpenRouterOptions extends FetchOpenRouterOptions {
  force?: boolean;
  now?: () => number;
  ttlSeconds?: number;
  storage?: CacheStorage | null;
  cacheApi?: CacheApiLike | null;
  origin?: string;
  fallbackOnError?: boolean;
}

/**
 * Live OpenRouter catalog behind the 12h TTL cache, falling back to the bundled
 * static snapshot JSON when the network call fails.
 */
export async function loadOpenRouterCatalog(
  options: CachedOpenRouterOptions = {},
): Promise<OpenRouterCatalog> {
  const now = options.now ?? Date.now;
  try {
    const result = await withCache<OpenRouterCatalogModel[]>(
      OPENROUTER_CACHE_KEY,
      async () => {
        const catalog = await fetchOpenRouterCatalog(options);
        return catalog.models;
      },
      {
        force: options.force,
        now,
        ttlSeconds: options.ttlSeconds,
        storage: options.storage,
        cacheApi: options.cacheApi,
        origin: options.origin,
      } satisfies CacheOptions & { force?: boolean },
    );
    return {
      models: result.value,
      fetchedAt: result.fetchedAt,
      source: 'live',
      totalCount: result.value.length,
    };
  } catch (err) {
    if (options.fallbackOnError === false) throw err;
    return loadFallbackCatalog(now());
  }
}

export function catalogStats(models: OpenRouterCatalogModel[]): {
  total: number;
  free: number;
  vision: number;
  reasoning: number;
  tools: number;
  deprecated: number;
  providers: number;
} {
  return {
    total: models.length,
    free: models.filter((m) => m.isFree).length,
    vision: models.filter((m) => m.supportsVision).length,
    reasoning: models.filter((m) => m.supportsReasoning).length,
    tools: models.filter((m) => m.supportsTools).length,
    deprecated: models.filter((m) => m.deprecated).length,
    providers: new Set(models.map((m) => m.provider)).size,
  };
}

export function searchModels(
  models: OpenRouterCatalogModel[],
  query: string,
): OpenRouterCatalogModel[] {
  const q = query.trim().toLowerCase();
  if (!q) return models;
  return models.filter(
    (m) =>
      m.id.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.provider.toLowerCase().includes(q),
  );
}
