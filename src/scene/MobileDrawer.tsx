/**
 * Collapsible mobile bottom dock for <640px screens — shows exact parallel track ratio.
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
  tracksOpen: boolean;
  legendOpen: boolean;
  onToggleCityHall: () => void;
  onToggleTracks: () => void;
  runningCount: number;
  maxTracks: number;
  onToggleLegend: () => void;
}

const PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'street-fly', label: 'Citadel' },
  { id: 'shipyards', label: 'Docks' },
  { id: 'guilds', label: 'Guilds' },
  { id: 'cf-harbor', label: 'Infra' },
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
  tracksOpen,
  legendOpen,
  onToggleCityHall,
  onToggleTracks,
  runningCount,
  maxTracks,
  onToggleLegend,
}: Props) {
  const [scrubberOpen, setScrubberOpen] = useState(false);

  return (
    <div className="sm:hidden mt-auto bg-[#070b14]/90 backdrop-blur-md border-t border-slate-800 pointer-events-auto">
      <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-slate-800/80">
        <button
          onClick={onToggleCityHall}
          aria-pressed={cityHallOpen}
          aria-label="Toggle System Health"
          className={[
            'px-2 py-1 rounded text-xs font-mono border transition-colors',
            cityHallOpen
              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
              : 'bg-slate-900/80 border-slate-700 text-slate-300',
          ].join(' ')}
        >
          🏛 Health
        </button>

        <button
          onClick={onToggleTracks}
          aria-pressed={tracksOpen}
          aria-label="Toggle Worker Tracks"
          className={[
            'px-2 py-1 rounded text-xs font-mono border transition-colors',
            tracksOpen
              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
              : runningCount > 0
                ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                : 'bg-slate-900/80 border-slate-700 text-slate-300',
          ].join(' ')}
        >
          ⚡ {runningCount}/{maxTracks}
        </button>

        <button
          onClick={onToggleLegend}
          aria-pressed={legendOpen}
          aria-label="Toggle System Guide"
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

      {scrubberOpen && (
        <div className="px-3 py-2 border-b border-slate-800/80 bg-black/30">
          <Scrubber state={scrubberState} onChange={onScrubberChange} />
        </div>
      )}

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
