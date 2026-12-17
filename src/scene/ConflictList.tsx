/**
 * Read-only Schedule & Overlap Visualizer — zero mutations, clicks jump Scrubber to see trains live.
 */
import { useMemo } from 'react';
import type { Collision } from '../engine/collisions';
import type { TrainSchedule } from '../engine/trainScheduler';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function minuteLabel(m: number): string {
  const h = Math.floor(m / 60) % 24;
  const min = m % 60;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

interface Props {
  open: boolean;
  onClose: () => void;
  collisions: Collision[];
  schedules: TrainSchedule[];
  onJumpToWindow?: (minute: number, weekday: number) => void;
}

export default function ConflictList({
  open,
  onClose,
  collisions,
  schedules,
  onJumpToWindow,
}: Props) {
  const scheduleNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of schedules) map.set(s.id, s.name);
    return map;
  }, [schedules]);

  if (!open) return null;

  return (
    <div
      className="absolute top-14 left-3 right-3 sm:left-auto sm:right-4 sm:w-80 z-30 bg-[#090d16]/94 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl pointer-events-auto flex flex-col max-h-[calc(100vh-13rem)]"
      role="dialog"
      aria-label="Schedule Radar"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 shrink-0">
        <span className="text-slate-100 text-sm font-semibold tracking-tight flex-1">
          ⚡ Schedule Radar
        </span>
        <span className="text-slate-400 text-[10px] font-mono">READ-ONLY</span>
        <button onClick={onClose} aria-label="Close Schedule Radar" className="text-slate-400 hover:text-white text-sm px-1">
          ✕
        </button>
      </div>

      <div className="overflow-y-auto flex-1 px-3 py-3 space-y-3">
        {/* Active Schedule Trains */}
        <section className="space-y-1.5">
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest">
            Running Transit Lines ({schedules.length})
          </div>
          {schedules.map((s) => (
            <div
              key={s.id}
              className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 space-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-100 text-xs font-medium truncate">{s.name}</span>
                <span className="text-cyan-300 text-[10px] font-mono shrink-0">{s.cadence}</span>
              </div>
              <div className="text-slate-400 text-[10px] font-mono truncate">
                {s.station} → {s.skyscraper}
              </div>
            </div>
          ))}
        </section>

        {/* Overlapping Schedule Windows */}
        <section className="space-y-1.5">
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest">
            Overlapping Windows ({collisions.length})
          </div>
          {collisions.length === 0 ? (
            <div className="text-center py-4 text-emerald-300 text-xs font-mono">✓ All schedules cleanly staggered</div>
          ) : (
            collisions.map((c, i) => (
              <button
                key={i}
                onClick={() => onJumpToWindow?.(c.minuteWindow[0], c.weekday)}
                className="w-full text-left rounded-lg border border-slate-800 hover:border-cyan-600/70 bg-slate-900/60 px-3 py-2 space-y-1 transition-colors"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-[10px] font-mono uppercase rounded px-1.5 py-0.5 ${
                      c.kind === 'skyscraper' ? 'text-rose-300 bg-rose-950/70' : 'text-amber-300 bg-amber-950/70'
                    }`}
                  >
                    {c.kind === 'skyscraper' ? 'same model' : 'same provider'}
                  </span>
                  <span className="text-slate-400 text-[10px] font-mono tabular-nums ml-auto">
                    {WEEKDAY_NAMES[c.weekday]} {minuteLabel(c.minuteWindow[0])}–{minuteLabel(c.minuteWindow[1])}
                  </span>
                </div>
                <div className="text-slate-200 text-xs truncate">
                  {c.scheduleIds.map((id) => scheduleNames.get(id) ?? id).join(' · ')}
                </div>
              </button>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
