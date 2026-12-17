/**
 * Collapsible mobile bottom dock for <640px screens — leaves canvas open by default
 * and never duplicates the top bar.
 */
import { useState } from 'react';
import type { CameraPreset } from './cameras';
import type { ScrubberState } from './Scrubber';
import Scrubber from './Scrubber';

interface Props {
  preset: CameraPreset;
  onPreset: (p: CameraPreset) => void;
  scrubberState: ScrubberState;
  onScrubberChange: (s: ScrubberState) => void;
  cityHallOpen: boolean;
  conflictOpen: boolean;
  legendOpen: boolean;
  onToggleCityHall: () => void;
  onToggleConflicts: () => void;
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

function fmtTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = Math.floor(minutes) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function MobileDrawer({
  preset,
  onPreset,
  scrubberState,
  onScrubberChange,
  cityHallOpen,
  conflictOpen,
  legendOpen,
  onToggleCityHall,
  onToggleConflicts,
  conflictCount,
  onToggleLegend,
}: Props) {
  const [scrubberOpen, setScrubberOpen] = useState(false);

  return (
    <div className="sm:hidden mt-auto bg-[#070b14]/90 backdrop-blur-md border-t border-slate-800 pointer-events-auto">
      {/* Row 1: Action drawers + Scrubber toggle */}
      <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-slate-800/80">
        <button
          onClick={onToggleCityHall}
          aria-pressed={cityHallOpen}
          aria-label="Toggle City Hall"
          className={[
            'px-2 py-1 rounded text-xs font-mono border transition-colors',
            cityHallOpen
              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
              : 'bg-slate-900/80 border-slate-700 text-slate-300',
          ].join(' ')}
        >
          🏛 Hall
        </button>

        <button
          onClick={onToggleConflicts}
          aria-pressed={conflictOpen}
          aria-label={`Toggle Conflict Radar (${conflictCount})`}
          className={[
            'px-2 py-1 rounded text-xs font-mono border transition-colors',
            conflictOpen
              ? 'bg-rose-500/25 border-rose-500 text-rose-200'
              : conflictCount > 0
                ? 'bg-rose-950/60 border-rose-700/80 text-rose-300'
                : 'bg-slate-900/80 border-slate-700 text-slate-300',
          ].join(' ')}
        >
          ⚡ {conflictCount}
        </button>

        <button
          onClick={onToggleLegend}
          aria-pressed={legendOpen}
          aria-label="Toggle City Guide"
          className={[
            'px-2 py-1 rounded text-xs font-mono border transition-colors',
            legendOpen
              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
              : 'bg-slate-900/80 border-slate-700 text-slate-300',
          ].join(' ')}
        >
          🗺
        </button>

        <button
          onClick={() => setScrubberOpen((v) => !v)}
          aria-expanded={scrubberOpen}
          aria-label="Toggle 24h time scrubber"
          className={[
            'ml-auto px-2.5 py-1 rounded text-xs font-mono tabular-nums border transition-colors',
            scrubberOpen
              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
              : 'bg-slate-900/80 border-slate-700 text-slate-300',
          ].join(' ')}
        >
          🕒 {fmtTime(scrubberState.clockMinutes)} {scrubberOpen ? '▾' : '▴'}
        </button>
      </div>

      {/* Expandable 24h Time Scrubber */}
      {scrubberOpen && (
        <div className="px-3 py-2 border-b border-slate-800/80 bg-black/30">
          <Scrubber state={scrubberState} onChange={onScrubberChange} />
        </div>
      )}

      {/* Row 2: Camera presets (5-column grid fits crisp at 360px-390px without clipping) */}
      <div className="grid grid-cols-5 gap-1.5 px-2.5 py-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => onPreset(p.id)}
            aria-pressed={preset === p.id}
            className={[
              'px-1 py-1.5 rounded-md text-[11px] font-mono border text-center truncate transition-colors',
              preset === p.id
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-slate-900/80 border-slate-700 text-slate-300',
            ].join(' ')}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
