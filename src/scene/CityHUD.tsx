/**
 * Titanium HUD overlay — top bar, camera presets, City Hall, Inspector, Legend,
 * Scrubber, Conflict List, Force Refresh, freshness badge.
 * All panels are code-split lazy; this module stays lightweight.
 */
import { lazy, Suspense, useState, useCallback } from 'react';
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
      ? 'text-emerald-400 border-emerald-800'
      : badge.kind === 'cached'
        ? 'text-amber-400 border-amber-800'
        : 'text-neutral-500 border-neutral-700';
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
  const [cityHallOpen, setCityHallOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [staggerEdits, setStaggerEdits] = useState<StaggerEdit[]>([]);

  const toggleCityHall = useCallback(() => setCityHallOpen((v) => !v), []);
  const toggleLegend = useCallback(() => setLegendOpen((v) => !v), []);
  const toggleConflicts = useCallback(() => setConflictOpen((v) => !v), []);

  return (
    <div className="absolute inset-0 pointer-events-none z-20 flex flex-col" aria-label="HUD">
      {/* ── Top bar ── */}
      <div className="flex items-center gap-2 px-4 py-2 bg-black/80 border-b border-[#242424] pointer-events-auto">
        <span className="text-neutral-100 font-semibold tracking-tight text-sm">Modelopolis</span>
        <span className="ml-1 text-neutral-600 text-xs font-mono tabular-nums hidden sm:inline">{buildingCount} bldg</span>

        <div className="ml-2 flex items-center gap-1.5">
          <BadgeChip badge={badge} />
          <button
            onClick={onForceRefresh}
            disabled={refreshing}
            aria-label="Force refresh data"
            title="Force Refresh"
            className="text-neutral-500 hover:text-neutral-200 disabled:opacity-40 text-xs font-mono border border-neutral-700 rounded px-1.5 py-0.5 transition-colors"
          >
            {refreshing ? '…' : '↻'}
          </button>
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          {/* City Hall [C] */}
          <button
            onClick={toggleCityHall}
            aria-pressed={cityHallOpen}
            aria-label="Toggle City Hall scorecard"
            title="City Hall [C key]"
            className={[
              'px-2 py-1 rounded text-xs font-mono border transition-colors',
              cityHallOpen
                ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                : 'bg-black/60 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200',
            ].join(' ')}
          >
            🏛 Hall
          </button>

          {/* Conflict Radar */}
          <button
            onClick={toggleConflicts}
            aria-pressed={conflictOpen}
            aria-label={`Conflict radar — ${collisions.length} conflict${collisions.length !== 1 ? 's' : ''}`}
            title="Conflict Radar"
            className={[
              'px-2 py-1 rounded text-xs font-mono border transition-colors',
              conflictOpen
                ? 'bg-rose-500/20 border-rose-600 text-rose-300'
                : collisions.length > 0
                  ? 'bg-black/60 border-rose-800 text-rose-400 hover:border-rose-600'
                  : 'bg-black/60 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200',
            ].join(' ')}
          >
            ⚡{collisions.length > 0 ? ` ${collisions.length}` : ''}
          </button>

          {/* Legend [L] */}
          <button
            onClick={toggleLegend}
            aria-pressed={legendOpen}
            aria-label="Toggle city guide legend"
            title="Legend [L key]"
            className={[
              'px-2 py-1 rounded text-xs font-mono border transition-colors',
              legendOpen
                ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                : 'bg-black/60 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200',
            ].join(' ')}
          >
            🗺
          </button>
        </div>
      </div>

      {/* ── Panels (lazy) ── */}
      <Suspense fallback={<PanelFallback />}>
        <CityHall
          open={cityHallOpen}
          onClose={() => setCityHallOpen(false)}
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
        />
      </Suspense>

      <Suspense fallback={<PanelFallback />}>
        <Legend open={legendOpen} onClose={() => setLegendOpen(false)} />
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
      <div className="mt-auto hidden sm:flex flex-col gap-2 pb-4 px-4 pointer-events-auto">
        {/* Scrubber */}
        <div className="max-w-lg mx-auto w-full bg-black/70 border border-[#242424] rounded-lg px-4 py-2">
          <Suspense fallback={null}>
            <Scrubber state={scrubberState} onChange={onScrubberChange} />
          </Suspense>
        </div>

        {/* Camera presets */}
        <div className="flex justify-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => onPreset(p.id)}
              aria-pressed={preset === p.id}
              className={[
                'px-3 py-1.5 rounded text-xs font-mono border transition-colors',
                preset === p.id
                  ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                  : 'bg-black/60 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200',
              ].join(' ')}
            >
              [{p.key}] {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── 390px mobile drawer ── */}
      <Suspense fallback={null}>
        <MobileDrawer
          preset={preset}
          onPreset={onPreset}
          scrubberState={scrubberState}
          onScrubberChange={onScrubberChange}
          buildingCount={buildingCount}
          badge={badge}
          onForceRefresh={onForceRefresh}
          refreshing={refreshing}
          onOpenCityHall={() => setCityHallOpen(true)}
          onOpenConflicts={() => setConflictOpen(true)}
          conflictCount={collisions.length}
          onToggleLegend={toggleLegend}
        />
      </Suspense>
    </div>
  );
}
