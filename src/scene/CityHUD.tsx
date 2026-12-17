/**
 * Titanium HUD overlay — mutually exclusive left/right drawers (zero overlaps),
 * desktop bottom scrubber & camera presets, and collapsible 390px MobileDrawer.
 */
import { lazy, Suspense, useState, useCallback, useEffect } from 'react';
import type { CameraPreset } from './cameras';
import type { FreshnessBadge } from '../engine/cache';
import type { PickResult } from './raycaster';
import type { OpenRouterCatalogModel } from '../engine/openrouter';
import type { Collision } from '../engine/collisions';
import type { TrainSchedule } from '../engine/trainScheduler';
import type { StaggerEdit } from './ConflictList';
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
  buildingCount: number;
  badge: FreshnessBadge;
  onForceRefresh: () => void;
  refreshing: boolean;
  pickInfo: PickResult | null;
  onClearPick: () => void;
  models: OpenRouterCatalogModel[];
  cityHallData: CityHallData;
  collisions: Collision[];
  schedules: TrainSchedule[];
  scrubberState: ScrubberState;
  onScrubberChange: (s: ScrubberState) => void;
  onApplyToSaeyon: (edits: StaggerEdit[]) => Promise<void>;
  applying: boolean;
  applyError: string | null;
}

const PRESETS: { id: CameraPreset; label: string; key: string }[] = [
  { id: 'overview', label: 'Overview', key: 'R' },
  { id: 'street-fly', label: 'Street', key: 'S' },
  { id: 'train-cam', label: 'Train Cam', key: 'T' },
  { id: 'cf-harbor', label: 'CF Harbor', key: 'C' },
  { id: 'aws-district', label: 'AWS', key: 'A' },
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
  buildingCount,
  badge,
  onForceRefresh,
  refreshing,
  pickInfo,
  onClearPick,
  models,
  cityHallData,
  collisions,
  schedules,
  scrubberState,
  onScrubberChange,
  onApplyToSaeyon,
  applying,
  applyError,
}: CityHUDProps) {
  // Left slot holds at most one of 'hall' | 'legend' (prevents panel overlaps!)
  const [leftPanel, setLeftPanel] = useState<'hall' | 'legend' | null>(null);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [staggerEdits, setStaggerEdits] = useState<StaggerEdit[]>([]);

  const cityHallOpen = leftPanel === 'hall';
  const legendOpen = leftPanel === 'legend';

  // Picking a 3D entity cleanly dismisses Conflict Radar on right slot
  useEffect(() => {
    if (pickInfo && pickInfo.kind !== 'none') {
      setConflictOpen(false);
    }
  }, [pickInfo]);

  const toggleCityHall = useCallback(() => {
    setLeftPanel((prev) => (prev === 'hall' ? null : 'hall'));
  }, []);

  const toggleLegend = useCallback(() => {
    setLeftPanel((prev) => (prev === 'legend' ? null : 'legend'));
  }, []);

  const toggleConflicts = useCallback(() => {
    setConflictOpen((prev) => {
      const next = !prev;
      if (next) onClearPick();
      return next;
    });
  }, [onClearPick]);

  // HUD panel keyboard shortcuts [H] Hall, [L] Legend
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'h' || e.key === 'H') toggleCityHall();
      if (e.key === 'l' || e.key === 'L') toggleLegend();
      if (e.key === 'Escape') {
        setLeftPanel(null);
        setConflictOpen(false);
        onClearPick();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleCityHall, toggleLegend, onClearPick]);

  return (
    <div className="absolute inset-0 pointer-events-none z-20 flex flex-col" aria-label="HUD">
      {/* ── Top bar ── */}
      <div className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-[#070b14]/85 backdrop-blur-md border-b border-slate-800/80 pointer-events-auto">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee] shrink-0" />
          <span className="text-slate-100 font-semibold tracking-tight text-sm truncate">Modelopolis</span>
          <span className="text-slate-400 text-[11px] font-mono tabular-nums shrink-0">{buildingCount} bldg</span>
        </div>

        <div className="ml-auto sm:ml-2 flex items-center gap-1.5">
          <BadgeChip badge={badge} />
          <button
            onClick={onForceRefresh}
            disabled={refreshing}
            aria-label="Force refresh data"
            title="Force Refresh Live Catalog"
            className="text-slate-300 hover:text-white disabled:opacity-40 text-xs font-mono border border-slate-700 bg-slate-900/70 rounded px-1.5 py-0.5 transition-colors"
          >
            {refreshing ? '…' : '↻'}
          </button>
        </div>

        {/* Desktop utility drawers (hidden on <sm where MobileDrawer owns them) */}
        <div className="hidden sm:flex ml-auto items-center gap-1.5">
          <button
            onClick={toggleCityHall}
            aria-pressed={cityHallOpen}
            aria-label="Toggle City Hall scorecard"
            title="City Hall [H]"
            className={[
              'px-2.5 py-1 rounded text-xs font-mono border transition-colors',
              cityHallOpen
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white',
            ].join(' ')}
          >
            🏛 Hall
          </button>

          <button
            onClick={toggleConflicts}
            aria-pressed={conflictOpen}
            aria-label={`Conflict radar — ${collisions.length} conflict${collisions.length !== 1 ? 's' : ''}`}
            title="Schedule Conflict Radar"
            className={[
              'px-2.5 py-1 rounded text-xs font-mono border transition-colors',
              conflictOpen
                ? 'bg-rose-500/25 border-rose-500 text-rose-200'
                : collisions.length > 0
                  ? 'bg-rose-950/50 border-rose-700/80 text-rose-300 hover:border-rose-500'
                  : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500',
            ].join(' ')}
          >
            ⚡ Radar{collisions.length > 0 ? ` (${collisions.length})` : ''}
          </button>

          <button
            onClick={toggleLegend}
            aria-pressed={legendOpen}
            aria-label="Toggle city guide legend"
            title="City Guide [L]"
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

      {/* ── Panels (lazy, mutually exclusive left/right slots) ── */}
      <Suspense fallback={<PanelFallback />}>
        <CityHall
          open={cityHallOpen}
          onClose={() => setLeftPanel(null)}
          data={cityHallData}
          onForceRefresh={onForceRefresh}
          refreshing={refreshing}
        />
      </Suspense>

      <Suspense fallback={<PanelFallback />}>
        <Inspector
          pick={pickInfo}
          onClose={onClearPick}
          models={models}
          schedules={schedules}
        />
      </Suspense>

      <Suspense fallback={<PanelFallback />}>
        <Legend open={legendOpen} onClose={() => setLeftPanel(null)} />
      </Suspense>

      <Suspense fallback={<PanelFallback />}>
        <ConflictList
          open={conflictOpen}
          onClose={() => setConflictOpen(false)}
          collisions={collisions}
          schedules={schedules}
          staggerEdits={staggerEdits}
          onStaggerChange={setStaggerEdits}
          onApplyToSaeyon={onApplyToSaeyon}
          applying={applying}
          applyError={applyError}
        />
      </Suspense>

      {/* ── Desktop bottom bar: camera presets + scrubber ── */}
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

      {/* ── 390px mobile bottom dock (zero top-bar duplication) ── */}
      <Suspense fallback={null}>
        <MobileDrawer
          preset={preset}
          onPreset={onPreset}
          scrubberState={scrubberState}
          onScrubberChange={onScrubberChange}
          cityHallOpen={cityHallOpen}
          conflictOpen={conflictOpen}
          legendOpen={legendOpen}
          onToggleCityHall={toggleCityHall}
          onToggleConflicts={toggleConflicts}
          conflictCount={collisions.length}
          onToggleLegend={toggleLegend}
        />
      </Suspense>
    </div>
  );
}
