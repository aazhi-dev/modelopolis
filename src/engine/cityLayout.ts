/**
 * Deterministic city layout engine — same input always produces same coordinates.
 * Districts: OpenRouter Skyline (D1), CF Harbor (D2), AWS Industrial (D3).
 */
import type { OpenRouterCatalogModel } from './openrouter';
import { PROVIDER_FAMILIES } from './openrouter';

export type RoofProp = 'helipad' | 'searchlight' | 'crown' | 'crane' | 'condemned' | 'none';
export type BuildingColor = 'emerald' | 'cyan' | 'indigo' | 'gold';
export type DistrictId = 'anthropic' | 'openai' | 'google' | 'deepseek' | 'qwen' | 'meta' | 'mistralai' | 'other' | 'free' | 'cf-harbor' | 'aws-district';

export interface BuildingDef {
  id: string;
  modelId: string;
  provider: string;
  district: DistrictId;
  x: number;
  z: number;
  height: number;
  width: number;
  depth: number;
  colorKey: BuildingColor;
  roofProps: RoofProp[];
  instanceIndex: number;
  label: string;
}

export interface SkyBridge {
  id: string;
  fromBuildingId: string;
  toBuildingId: string;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  y: number;
  kind: 'primary' | 'fallback' | 'swap';
}

export interface DistrictBounds {
  id: DistrictId;
  centerX: number;
  centerZ: number;
  halfW: number;
  halfD: number;
  label: string;
}

export interface CfPropMesh {
  kind: 'pages-tower' | 'worker-pier' | 'zone-lighthouse' | 'd1-vault' | 'r2-warehouse';
  x: number;
  z: number;
  label: string;
}

export interface AwsPropMesh {
  kind: 'ecs-pod' | 'rds-cylinder' | 's3-silo' | 'secrets-vault' | 'ec2-truck';
  x: number;
  z: number;
  label: string;
  active: boolean;
}

export interface CityLayout {
  buildings: BuildingDef[];
  skybridges: SkyBridge[];
  districtBounds: DistrictBounds[];
  cfProps: CfPropMesh[];
  awsProps: AwsPropMesh[];
  instanceCount: number;
}

// Deterministic seeded LCG for reproducible jitter
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }
  return h >>> 0;
}

function getColor(model: OpenRouterCatalogModel): BuildingColor {
  if (model.isFree) return 'emerald';
  if (model.promptPricePerM < 0.5) return 'cyan';
  if (model.promptPricePerM <= 2) return 'indigo';
  return 'gold';
}

function getRoofProps(model: OpenRouterCatalogModel): RoofProp[] {
  const props: RoofProp[] = [];
  if (model.supportsTools) props.push('helipad');
  if (model.supportsVision) props.push('searchlight');
  if (model.supportsReasoning) props.push('crown');
  const ageMs = Date.now() - model.created * 1000;
  if (ageMs < 14 * 24 * 3600 * 1000) props.push('crane');
  if (model.deprecated) props.push('condemned');
  if (props.length === 0) props.push('none');
  return props;
}

function getDistrict(provider: string): DistrictId {
  const p = provider.toLowerCase();
  for (const f of PROVIDER_FAMILIES) {
    if (p.startsWith(f)) return f as DistrictId;
  }
  return 'other';
}

/** District grid positions (center X, Z) — fixed layout matching treemap spec */
const DISTRICT_CENTERS: Record<DistrictId, [number, number]> = {
  anthropic:   [-220, -150],
  openai:      [   0, -150],
  google:      [ 220, -150],
  deepseek:    [-220,    0],
  qwen:        [   0,    0],
  meta:        [ 220,    0],
  mistralai:   [-220,  150],
  other:       [   0,  150],
  free:        [ 220,  150],
  'cf-harbor': [-400,  -50],
  'aws-district': [400,  -50],
};

const DISTRICT_LABELS: Record<DistrictId, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  google: 'Google',
  deepseek: 'DeepSeek',
  qwen: 'Qwen',
  meta: 'Meta',
  mistralai: 'Mistral',
  other: 'Other',
  free: 'Free Eco Park',
  'cf-harbor': 'CF Harbor',
  'aws-district': 'AWS District',
};

export function buildCityLayout(models: OpenRouterCatalogModel[]): CityLayout {
  const buildings: BuildingDef[] = [];
  const skybridges: SkyBridge[] = [];
  const cfProps: CfPropMesh[] = [];
  const awsProps: AwsPropMesh[] = [];

  // Group models by district
  const byDistrict = new Map<DistrictId, OpenRouterCatalogModel[]>();
  for (const id of Object.keys(DISTRICT_CENTERS) as DistrictId[]) {
    byDistrict.set(id, []);
  }

  for (const model of models) {
    const district = model.isFree ? 'free' : getDistrict(model.id.split('/')[0]);
    byDistrict.get(district)!.push(model);
  }

  let instanceIndex = 0;

  for (const [district, distModels] of byDistrict.entries()) {
    if (district === 'cf-harbor' || district === 'aws-district') continue;
    const [cx, cz] = DISTRICT_CENTERS[district];
    const rng = lcg(hashString(district));

    // Sorted for determinism: tallest first
    const sorted = [...distModels].sort((a, b) => b.contextLength - a.contextLength);

    // Grid layout within district cell
    const cols = Math.ceil(Math.sqrt(sorted.length + 1));
    const spacing = 12;

    for (let i = 0; i < sorted.length; i++) {
      const model = sorted[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const jitterX = (rng() - 0.5) * 2;
      const jitterZ = (rng() - 0.5) * 2;
      const x = cx - (cols * spacing) / 2 + col * spacing + spacing / 2 + jitterX;
      const z = cz - (cols * spacing) / 2 + row * spacing + spacing / 2 + jitterZ;
      const ctxLog = Math.log2(Math.max(1, model.contextLength));
      const height = Math.max(4, ctxLog * 2.5);
      const width = 3 + rng() * 3;
      const depth = 3 + rng() * 3;

      buildings.push({
        id: `bld-${instanceIndex}`,
        modelId: model.id,
        provider: model.id.split('/')[0],
        district,
        x,
        z,
        height,
        width,
        depth,
        colorKey: getColor(model),
        roofProps: getRoofProps(model),
        instanceIndex,
        label: model.name,
      });
      instanceIndex++;
    }
  }

  // Pad to 500+ synthetic placeholder buildings if real models are fewer
  const MIN_BUILDINGS = 500;
  if (buildings.length < MIN_BUILDINGS) {
    const toAdd = MIN_BUILDINGS - buildings.length;
    const rngPad = lcg(0xdeadbeef);
    for (let i = 0; i < toAdd; i++) {
      const district: DistrictId = (['anthropic', 'openai', 'google', 'other', 'free'] as const)[i % 5];
      const [pcx, pcz] = DISTRICT_CENTERS[district];
      const x = pcx + (rngPad() - 0.5) * 160;
      const z = pcz + (rngPad() - 0.5) * 160;
      const height = 4 + rngPad() * 20;
      buildings.push({
        id: `bld-pad-${instanceIndex}`,
        modelId: `synthetic/${i}`,
        provider: district,
        district,
        x,
        z,
        height,
        width: 3 + rngPad() * 3,
        depth: 3 + rngPad() * 3,
        colorKey: 'cyan',
        roofProps: ['none'],
        instanceIndex,
        label: `Building ${instanceIndex}`,
      });
      instanceIndex++;
    }
  }

  // CF Harbor props
  const [cfx, cfz] = DISTRICT_CENTERS['cf-harbor'];
  const cfKinds: CfPropMesh['kind'][] = ['pages-tower', 'worker-pier', 'zone-lighthouse', 'd1-vault', 'r2-warehouse'];
  for (let i = 0; i < cfKinds.length; i++) {
    cfProps.push({
      kind: cfKinds[i],
      x: cfx + (i - 2) * 20,
      z: cfz + (i % 2 === 0 ? -15 : 15),
      label: cfKinds[i].replace(/-/g, ' '),
    });
  }

  // AWS District props
  const [awsx, awsz] = DISTRICT_CENTERS['aws-district'];
  const awsKinds: Array<{ kind: AwsPropMesh['kind']; active: boolean }> = [
    { kind: 'ecs-pod', active: true },
    { kind: 'rds-cylinder', active: true },
    { kind: 's3-silo', active: true },
    { kind: 'secrets-vault', active: true },
    { kind: 'ec2-truck', active: false },
  ];
  for (let i = 0; i < awsKinds.length; i++) {
    awsProps.push({
      kind: awsKinds[i].kind,
      x: awsx + (i - 2) * 20,
      z: awsz + (i % 2 === 0 ? -15 : 15),
      label: awsKinds[i].kind.replace(/-/g, ' '),
      active: awsKinds[i].active,
    });
  }

  // Skybridges: connect primary → fb1 → fb2 within same provider family
  const buildingsByProvider = new Map<string, BuildingDef[]>();
  for (const b of buildings) {
    if (!buildingsByProvider.has(b.provider)) buildingsByProvider.set(b.provider, []);
    buildingsByProvider.get(b.provider)!.push(b);
  }
  let sbIdx = 0;
  for (const [, pBuildings] of buildingsByProvider.entries()) {
    // Connect first 3 buildings as primary→fb1→fb2 chain
    const chain = pBuildings.slice(0, 3);
    for (let i = 0; i < chain.length - 1; i++) {
      const a = chain[i];
      const b = chain[i + 1];
      const kind: SkyBridge['kind'] = i === 0 ? 'primary' : 'fallback';
      skybridges.push({
        id: `sb-${sbIdx++}`,
        fromBuildingId: a.id,
        toBuildingId: b.id,
        fromX: a.x,
        fromZ: a.z,
        toX: b.x,
        toZ: b.z,
        y: Math.min(a.height, b.height) * 0.7,
        kind,
      });
    }
  }

  // District bounds
  const districtBounds: DistrictBounds[] = (Object.keys(DISTRICT_CENTERS) as DistrictId[]).map((id) => ({
    id,
    centerX: DISTRICT_CENTERS[id][0],
    centerZ: DISTRICT_CENTERS[id][1],
    halfW: 90,
    halfD: 90,
    label: DISTRICT_LABELS[id],
  }));

  return { buildings, skybridges, districtBounds, cfProps, awsProps, instanceCount: instanceIndex };
}
