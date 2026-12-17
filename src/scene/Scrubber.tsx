/**
 * 24h Time Scrubber — play/pause, speed (1×–60×), day selector (Mon–Sun), IST clock.
 * clockMinutes: 0–1439 (minutes since midnight IST)
 */
import { useEffect, useRef } from 'react';

export interface ScrubberState {
  clockMinutes: number;
  playing: boolean;
  speedMultiplier: number;
  weekday: number; // 0=Sun … 6=Sat
}

interface Props {
  state: ScrubberState;
  onChange: (s: ScrubberState) => void;
}

const SPEEDS = [1, 5, 10, 30, 60];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function fmt(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} IST`;
}

export default function Scrubber({ state, onChange }: Props) {
  const rafRef = useRef<number>(0);
  const lastRef = useRef<number>(performance.now());
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const tick = (now: number) => {
      rafRef.current = requestAnimationFrame(tick);
      if (!stateRef.current.playing) { lastRef.current = now; return; }
      const dt = (now - lastRef.current) / 1000; // seconds
      lastRef.current = now;
      const advance = (dt * stateRef.current.speedMultiplier) / 60; // minutes per second at 1× = 1min/60s
      const next = (stateRef.current.clockMinutes + advance) % 1440;
      onChange({ ...stateRef.current, clockMinutes: next });
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  // onChange identity is stable; re-mount only on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setPlaying = (playing: boolean) => onChange({ ...state, playing });
  const setSpeed = (s: number) => onChange({ ...state, speedMultiplier: s });
  const setDay = (d: number) => onChange({ ...state, weekday: d });
  const scrub = (v: number) => onChange({ ...state, clockMinutes: v });

  return (
    <div className="flex flex-col gap-1.5 w-full pointer-events-auto">
      {/* Clock + play controls */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setPlaying(!state.playing)}
          aria-label={state.playing ? 'Pause' : 'Play'}
          title={state.playing ? 'Pause' : 'Play'}
          className="w-7 h-7 flex items-center justify-center rounded bg-neutral-800 border border-neutral-700 text-neutral-200 hover:border-neutral-500 text-sm"
        >
          {state.playing ? '⏸' : '▶'}
        </button>
        <span className="text-neutral-200 text-xs font-mono tabular-nums w-20">{fmt(Math.floor(state.clockMinutes))}</span>
        {/* Speed picker */}
        <div className="flex gap-1 ml-auto">
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              aria-pressed={state.speedMultiplier === s}
              className={[
                'px-1.5 py-0.5 rounded text-[10px] font-mono border transition-colors',
                state.speedMultiplier === s
                  ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                  : 'bg-black/60 border-neutral-700 text-neutral-500 hover:border-neutral-500 hover:text-neutral-300',
              ].join(' ')}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>

      {/* Seek bar */}
      <input
        type="range"
        min={0}
        max={1439}
        step={1}
        value={Math.floor(state.clockMinutes)}
        onChange={(e) => scrub(Number(e.target.value))}
        aria-label="Time scrubber"
        className="w-full h-1.5 accent-cyan-500 cursor-pointer"
      />

      {/* Day selector */}
      <div className="flex gap-1">
        {DAYS.map((d, i) => (
          <button
            key={d}
            onClick={() => setDay(i)}
            aria-pressed={state.weekday === i}
            className={[
              'flex-1 py-0.5 rounded text-[10px] font-mono border transition-colors',
              state.weekday === i
                ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                : 'bg-black/60 border-neutral-700 text-neutral-500 hover:border-neutral-500 hover:text-neutral-200',
            ].join(' ')}
          >
            {d}
          </button>
        ))}
      </div>
    </div>
  );
}
