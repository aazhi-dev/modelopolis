/**
 * Read-only Titanium System HUD — displays precise Parallel Track occupancy (e.g. 0/3 Standby vs 2/3 Running),
 * Live Backlog Queues, Provider Guild Directory, and Scrubber.
 */
import { lazy, Suspense, useState, useCallback, useEffect } from 'react';
import type { CameraPreset } from './cameras';
import type { FreshnessBadge } from '../engine/cache';
import type { PickResult } from './raycaster';
import type { OpenRouterCatalogModel } from '../engine/openrouter';
import type { TrainSchedule } from '../engine/trainScheduler';
import type { SystemWorldLayout } from '../engine/systemMap';
import type { WorkSnapshot } from '../engine/workEngine';
import type { ScrubberState } from './Scrubber';
import type { CityHallData } from './CityHall';

const CityHall = lazy(() => import('./CityHall'));
const Inspector = lazy(() => import('./Inspector'));
const Legend = lazy(() => import('./Legend'));
const Scrubber = lazy(() => import('./Scrubber'));
const ConflictList = lazy(() => import('./ConflictList'));
const MobileDrawer = lazy(() => import('./MobileDrawer'));

export interface CityHUDProps {
  preset: CameraPreset;
  onPreset: (p: CameraPreset) => void;
  world: SystemWorldLayout;
  models: OpenRouterCatalogModel[];
  badge: FreshnessBadge;
  onForceRefresh: () => void;
  refreshing: boolean;
  pickInfo: PickResult | null;
  onSelectPick: (p: PickResult | null) => void;
  cityHallData: CityHallData;
  schedules: TrainSchedule[];
  workSnapshot: WorkSnapshot;
  simulateReplay: boolean;
  onToggleReplay: () => void;
  scrubberState: ScrubberState;
  onScrubberChange: (s: ScrubberState) => void;
}

const PRESETS: { id: CameraPreset; label: string; key: string }[] = [
  { id: 'overview', label: 'Overview', key: 'R' },
  { id: 'street-fly', label: 'Citadel', key: 'S' },
  { id: 'shipyards', label: 'Shipyards', key: 'W' },
  { id: 'guilds', label: 'Guilds', key: 'G' },
  { id: 'cf-harbor', label: 'Infra', key: 'C' },
];

function BadgeChip({ badge }: { badge: FreshnessBadge }) {
  const color =
    badge.kind === 'live'
      ? 'text-emerald-300 border-emerald-700/80 bg-emerald-950/50'
      : badge.kind === 'cached'
        ? 'text-amber-300 border-amber-700/80 bg-amber-950/50'
        : 'text-slate-300 border-slate-700 bg-slate-900/70';
  return (
    <span className={`text-[10px] font-mono tabular-nums border rounded px-1.5 py-0.5 ${color}`}>
      {badge.label}
    </span>
  );
}

const PanelFallback = () => null;

export default function CityHUD({
  preset,
  onPreset,
  world,
  models,
  badge,
  onForceRefresh,
  refreshing,
  pickInfo,
  onSelectPick,
  cityHallData,
  schedules,
  workSnapshot,
  simulateReplay,
  onToggleReplay,
  scrubberState,
  onScrubberChange,
}: CityHUDProps) {
  const [leftPanel, setLeftPanel] = useState<'hall' | 'legend' | null>(null);
  const [tracksOpen, setTracksOpen] = useState(false);

  const cityHallOpen = leftPanel === 'hall';
  const legendOpen = leftPanel === 'legend';

  useEffect(() => {
    if (pickInfo && pickInfo.kind !== 'none') {
      setTracksOpen(false);
    }
  }, [pickInfo]);

  const toggleCityHall = useCallback(() => {
    setLeftPanel((prev) => (prev === 'hall' ? null : 'hall'));
  }, []);

  const toggleLegend = useCallback(() => {
    setLeftPanel((prev) => (prev === 'legend' ? null : 'legend'));
  }, []);

  const toggleTracks = useCallback(() => {
    setTracksOpen((prev) => {
      const next = !prev;
      if (next) onSelectPick(null);
      return next;
    });
  }, [onSelectPick]);

  const handleInspectGuild = useCallback(
    (guildId: string) => {
      const g = world.guilds.find((x) => x.id === guildId);
      if (!g) return;
      onPreset('guilds');
      onSelectPick({ kind: 'guild', id: g.id, label: g.name, point: pickInfo?.point ?? ({} as any) });
    },
    [world.guilds, onPreset, onSelectPick, pickInfo?.point],
  );

  const handleFocusNode = useCallback(
    (nodeId: string) => {
      const n = world.nodes.find((x) => x.id === nodeId);
      if (!n) return;
      onSelectPick({ kind: 'system-node', id: n.id, label: n.label, point: pickInfo?.point ?? ({} as any) });
    },
    [world.nodes, onSelectPick, pickInfo?.point],
  );

  const handleJumpToWindow = useCallback(
    (minute: number, weekday: number) => {
      onScrubberChange({ ...scrubberState, clockMinutes: minute, weekday });
    },
    [scrubberState, onScrubberChange],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'h' || e.key === 'H') toggleCityHall();
      if (e.key === 'l' || e.key === 'L') toggleLegend();
      if (e.key === 'Escape') {
        setLeftPanel(null);
        setTracksOpen(false);
        onSelectPick(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleCityHall, toggleLegend, onSelectPick]);

  const { runningCount, maxParallelWorkers } = workSnapshot;
  const healthDot =
    runningCount > 0
      ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
      : world.overallHealth === 'healthy'
        ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
        : 'bg-amber-400 shadow-[0_0_8px_#fbbf24]';

  return (
    <div className="absolute inset-0 pointer-events-none z-20 flex flex-col" aria-label="HUD">
      <div className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-[#070b14]/88 backdrop-blur-md border-b border-slate-800/80 pointer-events-auto">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${healthDot}`} />
          <span className="text-slate-100 font-semibold tracking-tight text-sm truncate">Modelopolis</span>
          <span className="hidden md:inline text-slate-400 text-[11px] font-mono">
            {runningCount > 0
              ? `${runningCount}/${maxParallelWorkers} tracks busy`
              : `Standby · 0/${maxParallelWorkers} tracks`}
          </span>
          {simulateReplay && (
            <span className="text-[9px] font-mono text-amber-300 border border-amber-700/70 bg-amber-950/50 rounded px-1">
              REPLAY
            </span>
          )}
        </div>

        <div className="ml-auto sm:ml-2 flex items-center gap-1.5">
          <BadgeChip badge={badge} />
          <button
            onClick={onForceRefresh}
            disabled={refreshing}
            aria-label="Force refresh telemetry"
            title="Refresh Telemetry"
            className="text-slate-300 hover:text-white disabled:opacity-40 text-xs font-mono border border-slate-700 bg-slate-900/70 rounded px-1.5 py-0.5 transition-colors"
          >
            {refreshing ? '…' : '↻'}
          </button>
        </div>

        <div className="hidden sm:flex ml-auto items-center gap-1.5">
          <button
            onClick={toggleCityHall}
            aria-pressed={cityHallOpen}
            aria-label="Toggle System Health"
            title="System Health [H]"
            className={[
              'px-2.5 py-1 rounded text-xs font-mono border transition-colors',
              cityHallOpen
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white',
            ].join(' ')}
          >
            🏛 Health
          </button>

          <button
            onClick={toggleTracks}
            aria-pressed={tracksOpen}
            aria-label="Toggle Worker Tracks"
            title="Parallel Worker Tracks & Queues"
            className={[
              'px-2.5 py-1 rounded text-xs font-mono border transition-colors',
              tracksOpen
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : runningCount > 0
                  ? 'bg-emerald-950/50 border-emerald-700 text-emerald-200 hover:border-emerald-400'
                  : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white',
            ].join(' ')}
          >
            ⚡ Tracks ({runningCount}/{maxParallelWorkers})
          </button>

          <button
            onClick={toggleLegend}
            aria-pressed={legendOpen}
            aria-label="Toggle System Guide"
            title="System Guide [L]"
            className={[
              'px-2.5 py-1 rounded text-xs font-mono border transition-colors',
              legendOpen
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white',
            ].join(' ')}
          >
            🗺 Guide
          </button>
        </div>
      </div>

      <Suspense fallback={<PanelFallback />}>
        <CityHall
          open={cityHallOpen}
          onClose={() => setLeftPanel(null)}
          data={cityHallData}
          world={world}
          onForceRefresh={onForceRefresh}
          refreshing={refreshing}
          onFocusNode={handleFocusNode}
        />
      </Suspense>

      <Suspense fallback={<PanelFallback />}>
        <Inspector
          pick={pickInfo}
          onClose={() => onSelectPick(null)}
          world={world}
          models={models}
          schedules={schedules}
          activeJobs={workSnapshot.activeJobs}
          onInspectGuild={handleInspectGuild}
        />
      </Suspense>

      <Suspense fallback={<PanelFallback />}>
        <Legend open={legendOpen} onClose={() => setLeftPanel(null)} />
      </Suspense>

      <Suspense fallback={<PanelFallback />}>
        <ConflictList
          open={tracksOpen}
          onClose={() => setTracksOpen(false)}
          workSnapshot={workSnapshot}
          schedules={schedules}
          simulateReplay={simulateReplay}
          onToggleReplay={onToggleReplay}
          onJumpToWindow={handleJumpToWindow}
        />
      </Suspense>

      <div className="mt-auto hidden sm:flex flex-col gap-2 pb-4 px-4 pointer-events-none">
        <div className="max-w-lg mx-auto w-full bg-[#070b14]/85 backdrop-blur-md border border-slate-800/90 rounded-xl px-4 py-2.5 shadow-xl pointer-events-auto">
          <Suspense fallback={null}>
            <Scrubber state={scrubberState} onChange={onScrubberChange} />
          </Suspense>
        </div>

        <div className="flex justify-center gap-2 pointer-events-auto">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => onPreset(p.id)}
              aria-pressed={preset === p.id}
              className={[
                'px-3 py-1.5 rounded-lg text-xs font-mono border backdrop-blur-md transition-colors',
                preset === p.id
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.2)]'
                  : 'bg-[#070b14]/80 border-slate-700/80 text-slate-300 hover:border-slate-500 hover:text-white',
              ].join(' ')}
            >
              [{p.key}] {p.label}
            </button>
          ))}
        </div>
      </div>

      <Suspense fallback={null}>
        <MobileDrawer
          preset={preset}
          onPreset={onPreset}
          scrubberState={scrubberState}
          onScrubberChange={onScrubberChange}
          cityHallOpen={cityHallOpen}
          tracksOpen={tracksOpen}
          legendOpen={legendOpen}
          onToggleCityHall={toggleCityHall}
          onToggleTracks={toggleTracks}
          runningCount={runningCount}
          maxTracks={maxParallelWorkers}
          onToggleLegend={toggleLegend}
        />
      </Suspense>
    </div>
  );
}
