/**
 * 390px mobile bottom drawer — collapses to leave canvas unobstructed.
 * Shows camera presets, scrubber, quick stats at ≤390px viewport.
 */
import type { CameraPreset } from './cameras';
import type { ScrubberState } from './Scrubber';
import Scrubber from './Scrubber';
import type { FreshnessBadge } from '../engine/cache';

interface Props {
  preset: CameraPreset;
  onPreset: (p: CameraPreset) => void;
  scrubberState: ScrubberState;
  onScrubberChange: (s: ScrubberState) => void;
  buildingCount: number;
  badge: FreshnessBadge;
  onForceRefresh: () => void;
  refreshing: boolean;
  onOpenCityHall: () => void;
  onOpenConflicts: () => void;
  conflictCount: number;
  onToggleLegend: () => void;
}

const PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'street-fly', label: 'Street' },
  { id: 'train-cam', label: 'Train' },
  { id: 'cf-harbor', label: 'CF' },
  { id: 'aws-district', label: 'AWS' },
];

function FreshChip({ badge }: { badge: FreshnessBadge }) {
  const color =
    badge.kind === 'live'
      ? 'text-emerald-400 border-emerald-800'
      : badge.kind === 'cached'
        ? 'text-amber-400 border-amber-800'
        : 'text-neutral-500 border-neutral-700';
  return (
    <span className={`text-[10px] font-mono tabular-nums border rounded px-1 py-0.5 ${color}`}>
      {badge.label}
    </span>
  );
}

export default function MobileDrawer({
  preset,
  onPreset,
  scrubberState,
  onScrubberChange,
  buildingCount,
  badge,
  onForceRefresh,
  refreshing,
  onOpenCityHall,
  onOpenConflicts,
  conflictCount,
  onToggleLegend,
}: Props) {
  return (
    /* Only visible on small screens (sm:hidden) */
    <div className="sm:hidden absolute bottom-0 left-0 right-0 z-30 bg-[#0B0B0B] border-t border-[#242424] pointer-events-auto">
      {/* Top handle bar */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-[#242424]">
        <span className="text-neutral-500 text-[10px] font-mono tabular-nums">{buildingCount} bldg</span>
        <FreshChip badge={badge} />
        <button
          onClick={onForceRefresh}
          disabled={refreshing}
          aria-label="Force refresh"
          title="Force Refresh"
          className="text-neutral-500 hover:text-neutral-200 disabled:opacity-40 text-xs"
        >
          ↻
        </button>
        <div className="ml-auto flex gap-1.5">
          <button
            onClick={onOpenCityHall}
            aria-label="Open City Hall"
            title="City Hall"
            className="text-neutral-400 hover:text-neutral-100 text-xs border border-neutral-700 rounded px-2 py-0.5"
          >
            🏛
          </button>
          <button
            onClick={onOpenConflicts}
            aria-label={`Open conflict radar (${conflictCount})`}
            title="Conflict Radar"
            className={[
              'text-xs border rounded px-2 py-0.5',
              conflictCount > 0
                ? 'text-rose-300 border-rose-800 hover:border-rose-500'
                : 'text-neutral-400 border-neutral-700 hover:text-neutral-100',
            ].join(' ')}
          >
            ⚡{conflictCount > 0 ? ` ${conflictCount}` : ''}
          </button>
          <button
            onClick={onToggleLegend}
            aria-label="Toggle legend"
            title="Legend"
            className="text-neutral-400 hover:text-neutral-100 text-xs border border-neutral-700 rounded px-2 py-0.5"
          >
            🗺
          </button>
        </div>
      </div>

      {/* Camera presets */}
      <div className="flex gap-1 px-2 py-1.5 overflow-x-auto scrollbar-none">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => onPreset(p.id)}
            aria-pressed={preset === p.id}
            className={[
              'shrink-0 px-3 py-1 rounded text-xs font-mono border transition-colors',
              preset === p.id
                ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                : 'bg-black/60 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200',
            ].join(' ')}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Scrubber */}
      <div className="px-3 pb-3 pt-1">
        <Scrubber state={scrubberState} onChange={onScrubberChange} />
      </div>
    </div>
  );
}
