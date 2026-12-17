import { lazy, Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import type { CameraPreset } from './scene/cameras';
import { getISTMinutes } from './scene/colors';
import type { OpenRouterCatalogModel } from './engine/openrouter';
import { loadFallbackCatalog, loadOpenRouterCatalog } from './engine/openrouter';
import { freshnessBadge } from './engine/cache';
import type { FreshnessBadge } from './engine/cache';
import { detectConflicts } from './engine/collisions';
import type { Collision } from './engine/collisions';
import type { TrainSchedule } from './engine/trainScheduler';
import {
  estimateInfraCost,
  SAMPLE_AWS_INPUTS,
  SAMPLE_CLOUDFLARE_INPUTS,
  type AwsInputs,
  type CloudflareInputs,
} from './engine/infraCosts';
import {
  buildSystemWorld,
  DEFAULT_ASSIGNMENTS,
  DEFAULT_SYSTEM_SCHEDULES,
  type HiredModelAssignment,
} from './engine/systemMap';
import type { PickResult } from './scene/raycaster';
import type { CityHUDProps } from './scene/CityHUD';
import type { ScrubberState } from './scene/Scrubber';
import type { CityHallData } from './scene/CityHall';

const SystemCityScene = lazy(() => import('./scene/SystemCityScene'));
const CityHUD = lazy(() => import('./scene/CityHUD'));

interface SnapshotPayload {
  ok?: boolean;
  cachedAt?: number;
  snapshot?: {
    cachedAt?: number;
    openrouter?: { source?: 'live' | 'fallback'; models?: OpenRouterCatalogModel[] };
    saeyon?: {
      source?: 'live' | 'demo';
      agents?: {
        planner?: { model?: string };
        tiers?: {
          routine?: { primary?: string; fallbacks?: string[] };
          standard?: { primary?: string; fallbacks?: string[] };
          complex?: { primary?: string; fallbacks?: string[] };
        };
      };
      schedules?: Array<{ id?: string; name?: string; cadence?: string; station?: string; skyscraper?: string; provider?: string }>;
      budget?: { spendUsd?: number | null };
    };
    cloudflare?: {
      inputs?: CloudflareInputs;
      estimate?: { monthlyUsd?: number };
    };
    aws?: {
      inputs?: AwsInputs;
      estimate?: { monthlyUsd?: number };
    };
  };
}

function normalizeSchedules(
  raw: Array<{ id?: string; name?: string; cadence?: string; station?: string; skyscraper?: string; provider?: string }> | undefined,
): TrainSchedule[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_SYSTEM_SCHEDULES;
  const parsed = raw
    .filter((s) => s && typeof s.id === 'string' && typeof s.cadence === 'string')
    .map((s) => ({
      id: s.id!,
      name: s.name ?? s.id!,
      station: s.station ?? s.name ?? 'Saeyon Citadel',
      skyscraper: s.skyscraper ?? 'anthropic/claude-sonnet-4',
      provider: s.provider ?? 'anthropic',
      cadence: s.cadence!,
    }));
  return parsed.length > 0 ? parsed : DEFAULT_SYSTEM_SCHEDULES;
}

interface SaeyonAgentsPayload {
  planner?: { model?: string };
  tiers?: {
    routine?: { primary?: string; fallbacks?: string[] };
    standard?: { primary?: string; fallbacks?: string[] };
    complex?: { primary?: string; fallbacks?: string[] };
  };
}

function normalizeAssignments(agents: SaeyonAgentsPayload | undefined): HiredModelAssignment[] {
  if (!agents || typeof agents !== 'object') return DEFAULT_ASSIGNMENTS;
  const next = DEFAULT_ASSIGNMENTS.map((d) => ({ ...d, fallbackModelIds: [...d.fallbackModelIds] }));
  if (agents.planner?.model) {
    const p = next.find((a) => a.tier === 'planner');
    if (p) p.primaryModelId = agents.planner.model;
  }
  const mapTier = (tier: 'routine' | 'standard' | 'complex') => {
    const src = agents.tiers?.[tier];
    const dest = next.find((a) => a.tier === tier);
    if (src && dest) {
      if (src.primary) dest.primaryModelId = src.primary;
      if (Array.isArray(src.fallbacks) && src.fallbacks.length > 0) dest.fallbackModelIds = src.fallbacks;
    }
  };
  mapTier('routine');
  mapTier('standard');
  mapTier('complex');
  return next;
}

function countAwsTasks(inputs: AwsInputs): number {
  return (inputs.ecs ?? []).reduce(
    (sum, c) => sum + c.services.reduce((s, svc) => s + Math.max(0, svc.desiredCount), 0),
    0,
  );
}

export default function App() {
  const defaultInfra = useMemo(
    () => estimateInfraCost(SAMPLE_CLOUDFLARE_INPUTS, SAMPLE_AWS_INPUTS),
    [],
  );

  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [models, setModels] = useState<OpenRouterCatalogModel[]>(() => loadFallbackCatalog().models);
  const [badge, setBadge] = useState<FreshnessBadge>(() => freshnessBadge(null));
  const [refreshing, setRefreshing] = useState(false);
  const [pickInfo, setPickInfo] = useState<PickResult | null>(null);
  const [schedules, setSchedules] = useState<TrainSchedule[]>(DEFAULT_SYSTEM_SCHEDULES);
  const [assignments, setAssignments] = useState<HiredModelAssignment[]>(DEFAULT_ASSIGNMENTS);
  const [collisions, setCollisions] = useState<Collision[]>(() => detectConflicts(DEFAULT_SYSTEM_SCHEDULES));

  const [saeyonSpendUsd, setSaeyonSpendUsd] = useState<number | null>(12.4);
  const [cfInputs, setCfInputs] = useState<CloudflareInputs>(SAMPLE_CLOUDFLARE_INPUTS);
  const [cfCostUsd, setCfCostUsd] = useState<number | null>(defaultInfra.cloudflare.monthlyUsd);
  const [awsInputs, setAwsInputs] = useState<AwsInputs>(SAMPLE_AWS_INPUTS);
  const [awsCostUsd, setAwsCostUsd] = useState<number | null>(defaultInfra.aws.monthlyUsd);

  const [scrubberState, setScrubberState] = useState<ScrubberState>(() => ({
    clockMinutes: getISTMinutes(),
    playing: true,
    speedMultiplier: 1,
    weekday: new Date().getDay(),
  }));

  const loadData = useCallback(async (force = false) => {
    setRefreshing(true);
    try {
      try {
        const endpoint = force ? '/api/snapshot?force=1' : '/api/snapshot';
        const res = await fetch(endpoint, { headers: { accept: 'application/json' } });
        if (res.ok) {
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('application/json')) {
            const payload = (await res.json()) as SnapshotPayload;
            const snap = payload.snapshot;
            if (payload.ok && snap?.openrouter?.models?.length) {
              setModels(snap.openrouter.models);
              const cachedAtSec = snap.cachedAt ?? payload.cachedAt ?? Math.floor(Date.now() / 1000);
              setBadge(
                freshnessBadge(
                  snap.openrouter.source === 'live'
                    ? { source: 'live', fetchedAt: cachedAtSec * 1000 }
                    : null,
                ),
              );

              const nextSchedules = normalizeSchedules(snap.saeyon?.schedules);
              setSchedules(nextSchedules);
              setCollisions(detectConflicts(nextSchedules));
              setAssignments(normalizeAssignments(snap.saeyon?.agents));

              if (snap.saeyon?.budget?.spendUsd != null) {
                setSaeyonSpendUsd(snap.saeyon.budget.spendUsd);
              }
              if (snap.cloudflare?.inputs) setCfInputs(snap.cloudflare.inputs);
              if (snap.cloudflare?.estimate?.monthlyUsd != null) setCfCostUsd(snap.cloudflare.estimate.monthlyUsd);
              if (snap.aws?.inputs) setAwsInputs(snap.aws.inputs);
              if (snap.aws?.estimate?.monthlyUsd != null) setAwsCostUsd(snap.aws.estimate.monthlyUsd);
              return;
            }
          }
        }
      } catch {
        // Static preview or offline fallback below
      }

      try {
        const catalog = await loadOpenRouterCatalog({ force });
        setModels(catalog.models);
        setBadge(
          catalog.source === 'live'
            ? freshnessBadge({ source: 'live', fetchedAt: catalog.fetchedAt })
            : freshnessBadge(null),
        );
      } catch {
        const fallback = loadFallbackCatalog();
        setModels(fallback.models);
        setBadge(freshnessBadge(null));
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Camera keyboard shortcuts
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const camMap: Record<string, CameraPreset> = {
      r: 'overview', R: 'overview',
      s: 'street-fly', S: 'street-fly',
      t: 'train-cam', T: 'train-cam',
      w: 'shipyards', W: 'shipyards',
      g: 'guilds', G: 'guilds',
      c: 'cf-harbor', C: 'cf-harbor',
      a: 'aws-district', A: 'aws-district',
    };
    if (camMap[e.key]) setPreset(camMap[e.key]);
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const handleForceRefresh = useCallback(() => {
    void loadData(true);
  }, [loadData]);

  const world = useMemo(
    () =>
      buildSystemWorld({
        models,
        schedules,
        assignments,
        saeyonSpendUsd,
        cfCostUsd,
        awsCostUsd,
        conflictCount: collisions.length,
      }),
    [models, schedules, assignments, saeyonSpendUsd, cfCostUsd, awsCostUsd, collisions.length],
  );

  const cityHallData: CityHallData = {
    modelsTotal: models.length,
    guildsCount: world.guilds.length,
    saeyonSpendUsd,
    cfResources: {
      zones: cfInputs.zones?.length ?? 0,
      workers: cfInputs.workers?.length ?? 0,
      pages: cfInputs.pages?.length ?? 0,
      d1: cfInputs.d1?.length ?? 0,
      r2: cfInputs.r2?.length ?? 0,
    },
    cfCostUsd,
    awsResources: {
      ecsTasks: countAwsTasks(awsInputs),
      rdsInstances: awsInputs.rds?.length ?? 0,
      s3Buckets: awsInputs.s3?.length ?? 0,
      ec2Instances: awsInputs.ec2?.length ?? 0,
    },
    awsCostUsd,
    collisionCount: collisions.length,
    overallHealth: world.overallHealth,
    badge,
  };

  const hudProps: CityHUDProps = {
    preset,
    onPreset: setPreset,
    world,
    models,
    badge,
    onForceRefresh: handleForceRefresh,
    refreshing,
    pickInfo,
    onSelectPick: setPickInfo,
    cityHallData,
    collisions,
    schedules,
    scrubberState,
    onScrubberChange: setScrubberState,
  };

  return (
    <main className="relative w-full h-full bg-[#060a14] overflow-hidden select-none">
      <Suspense fallback={
        <div className="flex h-full w-full items-center justify-center text-slate-400 text-sm font-mono">
          Loading Modelopolis…
        </div>
      }>
        {models.length > 0 && (
          <SystemCityScene
            world={world}
            cameraPreset={preset}
            clockMinutes={Math.floor(scrubberState.clockMinutes)}
            playing={scrubberState.playing}
            onPick={setPickInfo}
          />
        )}
        <CityHUD {...hudProps} />
      </Suspense>
    </main>
  );
}
