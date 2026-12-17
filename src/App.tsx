import { lazy, Suspense, useState, useEffect, useCallback } from 'react';
import type { CameraPreset } from './scene/cameras';
import type { OpenRouterCatalogModel } from './engine/openrouter';
import { loadFallbackCatalog } from './engine/openrouter';
import { freshnessBadge } from './engine/cache';
import type { FreshnessBadge } from './engine/cache';
import { detectConflicts } from './engine/collisions';
import type { Collision } from './engine/collisions';
import type { TrainSchedule } from './engine/trainScheduler';
import type { PickResult } from './scene/raycaster';
import type { CityHUDProps } from './scene/CityHUD';
import type { StaggerEdit } from './scene/ConflictList';
import type { ScrubberState } from './scene/Scrubber';
import type { CityHallData } from './scene/CityHall';

const CityScene = lazy(() => import('./scene/CityScene'));
const CityHUD = lazy(() => import('./scene/CityHUD'));

function getISTMinutes(): number {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const ist = new Date(utcMs + 5.5 * 3_600_000);
  return ist.getHours() * 60 + ist.getMinutes();
}

/** Sample schedules — in production these come from Saeyon API via snapshot */
const SAMPLE_SCHEDULES: TrainSchedule[] = [
  { id: 'sched-gmail', name: 'Gmail Digest', station: 'Gmail Depot', skyscraper: 'anthropic/claude-3-5-haiku', provider: 'anthropic', cadence: 'Daily 08:00' },
  { id: 'sched-cal', name: 'Calendar Sync', station: 'Calendar Central', skyscraper: 'anthropic/claude-3-5-haiku', provider: 'anthropic', cadence: 'Daily 08:10' },
  { id: 'sched-news', name: 'News Summary', station: 'News Yard', skyscraper: 'google/gemini-flash-1.5', provider: 'google', cadence: 'Daily 09:00' },
  { id: 'sched-reddit', name: 'Reddit Digest', station: 'News Yard', skyscraper: 'google/gemini-flash-1.5', provider: 'google', cadence: 'Daily 09:05' },
  { id: 'sched-career', name: 'Career Check', station: 'Career Hub', skyscraper: 'openai/gpt-4o-mini', provider: 'openai', cadence: 'Mondays 10:00' },
];

export default function App() {
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [models, setModels] = useState<OpenRouterCatalogModel[]>([]);
  const [badge, setBadge] = useState<FreshnessBadge>({ kind: 'demo', label: 'Demo Fallback', ageSeconds: null, stale: true });
  const [refreshing, setRefreshing] = useState(false);
  const [pickInfo, setPickInfo] = useState<PickResult | null>(null);
  const [collisions, setCollisions] = useState<Collision[]>([]);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const [scrubberState, setScrubberState] = useState<ScrubberState>({
    clockMinutes: getISTMinutes(),
    playing: true,
    speedMultiplier: 1,
    weekday: new Date().getDay(),
  });

  useEffect(() => {
    const catalog = loadFallbackCatalog();
    setModels(catalog.models);
    setBadge(freshnessBadge(null));
  }, []);

  // Compute collisions from sample schedules
  useEffect(() => {
    setCollisions(detectConflicts(SAMPLE_SCHEDULES));
  }, []);

  // Keyboard shortcuts
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const camMap: Record<string, CameraPreset> = {
      r: 'overview', R: 'overview',
      s: 'street-fly', S: 'street-fly',
      t: 'train-cam', T: 'train-cam',
      c: 'cf-harbor', C: 'cf-harbor',
      a: 'aws-district', A: 'aws-district',
    };
    if (camMap[e.key]) setPreset(camMap[e.key]);
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const handleForceRefresh = useCallback(async () => {
    setRefreshing(true);
    // Re-load fallback (live fetch would go here when API is wired)
    await new Promise((r) => setTimeout(r, 600));
    const catalog = loadFallbackCatalog();
    setModels(catalog.models);
    setBadge(freshnessBadge(null));
    setRefreshing(false);
  }, []);

  const handleApplyToSaeyon = useCallback(async (edits: StaggerEdit[]) => {
    setApplying(true);
    setApplyError(null);
    try {
      const res = await fetch('/api/saeyon-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ edits }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setApplying(false);
    }
  }, []);

  const cityHallData: CityHallData = {
    modelsTotal: models.length,
    saeyonSpendUsd: null,
    cfResources: { zones: 1, workers: 2, pages: 1, d1: 1, r2: 1 },
    cfCostUsd: 0,
    awsResources: { ecsTasks: 2, rdsInstances: 1, s3Buckets: 3, ec2Instances: 1 },
    awsCostUsd: null,
    collisionCount: collisions.length,
    badge,
  };

  const hudProps: CityHUDProps = {
    preset,
    onPreset: setPreset,
    buildingCount: models.length,
    badge,
    onForceRefresh: handleForceRefresh,
    refreshing,
    pickInfo,
    onClearPick: () => setPickInfo(null),
    models,
    cityHallData,
    collisions,
    schedules: SAMPLE_SCHEDULES,
    scrubberState,
    onScrubberChange: setScrubberState,
    onApplyToSaeyon: handleApplyToSaeyon,
    applying,
    applyError,
  };

  return (
    <main className="relative w-full h-full bg-black overflow-hidden">
      <Suspense fallback={
        <div className="flex h-full w-full items-center justify-center text-neutral-500 text-sm">
          Loading Modelopolis…
        </div>
      }>
        {models.length > 0 && (
          <CityScene
            models={models}
            cameraPreset={preset}
            clockMinutes={Math.floor(scrubberState.clockMinutes)}
            onPick={setPickInfo}
          />
        )}
        <CityHUD {...hudProps} />
      </Suspense>
    </main>
  );
}
