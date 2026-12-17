/**
 * Parallel Worker Tracks & Backlog Queue Inspector (Read-Only):
 * Shows exact occupancy of Track 1..N (maxParallelWorkers), which task & model
 * is running on each track, real Backlog queue counts, and an explicit Replay toggle.
 */
import type { TrainSchedule } from '../engine/trainScheduler';
import type { WorkSnapshot } from '../engine/workEngine';
import { getISTMinutes } from './colors';

interface Props {
  open: boolean;
  onClose: () => void;
  workSnapshot: WorkSnapshot;
  schedules: TrainSchedule[];
  simulateReplay: boolean;
  onToggleReplay: () => void;
  onJumpToWindow?: (minute: number, weekday: number) => void;
}

const BURST_PRESETS = [
  { label: '08:30 Mail Triage', minute: 512, weekday: 4 },
  { label: '09:00 Model Watch', minute: 542, weekday: 4 },
  { label: 'Mon 10:00 Auto-Improve', minute: 605, weekday: 1 },
  { label: '00:00 Kaavalan Check', minute: 4, weekday: 4 },
];

export default function ConflictList({
  open,
  onClose,
  workSnapshot,
  schedules,
  simulateReplay,
  onToggleReplay,
  onJumpToWindow,
}: Props) {
  if (!open) return null;

  const { tracks, maxParallelWorkers, runningCount, plannerActive, backlog } = workSnapshot;

  return (
    <div
      className="absolute top-14 left-3 right-3 sm:left-auto sm:right-4 sm:w-80 z-30 bg-[#090d16]/94 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl pointer-events-auto flex flex-col max-h-[calc(100vh-13rem)]"
      role="dialog"
      aria-label="Parallel Worker Tracks"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 shrink-0">
        <span className="text-slate-100 text-sm font-semibold tracking-tight flex-1">
          ⚡ Worker Tracks
        </span>
        <span
          className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
            runningCount > 0
              ? 'text-emerald-300 border-emerald-700/80 bg-emerald-950/50'
              : 'text-slate-400 border-slate-700 bg-slate-900'
          }`}
        >
          {runningCount}/{maxParallelWorkers} RUNNING
        </span>
        <button onClick={onClose} aria-label="Close Worker Tracks" className="text-slate-400 hover:text-white text-sm px-1">
          ✕
        </button>
      </div>

      <div className="overflow-y-auto flex-1 px-3 py-3 space-y-3.5">
        {/* Planner Status Strip */}
        <div
          className={`rounded-lg border px-3 py-2 flex items-center justify-between text-xs ${
            plannerActive
              ? 'border-indigo-500/70 bg-indigo-950/35 text-indigo-200'
              : 'border-slate-800 bg-slate-900/50 text-slate-400'
          }`}
        >
          <span className="font-medium">Planner Backlog Staging</span>
          <span className="font-mono text-[10px] uppercase">
            {plannerActive ? '● Staging Tasks' : '○ Idle'}
          </span>
        </div>

        {/* Parallel Track Lanes 1..N */}
        <section className="space-y-1.5">
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest">
            Parallel Execution Lanes ({maxParallelWorkers})
          </div>
          {tracks.map((tr) => {
            const job = tr.job;
            return (
              <div
                key={tr.trackIndex}
                className={`rounded-lg border px-3 py-2 space-y-1 ${
                  job
                    ? 'border-cyan-700/80 bg-cyan-950/20'
                    : 'border-slate-800/80 bg-slate-900/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-semibold text-slate-200">
                    {tr.trackLabel}
                  </span>
                  {job ? (
                    <span className="text-[10px] font-mono text-cyan-300 truncate max-w-[160px]">
                      {job.hiredModelId.split('/')[1] ?? job.hiredModelId}
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-slate-500">STANDBY</span>
                  )}
                </div>
                {job ? (
                  <>
                    <div className="text-xs text-slate-100 truncate">{job.title}</div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                      <span className="truncate">{job.roleLabel}</span>
                      <span className="text-emerald-300 truncate text-right">{job.stageLabel}</span>
                    </div>
                  </>
                ) : (
                  <div className="text-[10px] text-slate-500">
                    No active worker running — awaiting ready backlog or trigger
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* Explicit Preview Replay & Schedule Triggers */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 text-[10px] font-mono uppercase tracking-widest">
              Preview Controls
            </span>
            <button
              onClick={() => onJumpToWindow?.(getISTMinutes(), new Date().getDay())}
              className="text-[10px] font-mono text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
            >
              ↺ Reset to Live Time
            </button>
          </div>
          <button
            onClick={onToggleReplay}
            aria-pressed={simulateReplay}
            className={[
              'w-full py-1.5 rounded-lg text-xs font-mono border transition-colors',
              simulateReplay
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-slate-900/80 border-slate-700 text-slate-200 hover:border-cyan-400',
            ].join(' ')}
          >
            {simulateReplay ? '⏹ Stop Backlog Rush Replay' : '▶ Replay Sample Backlog Rush'}
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            {BURST_PRESETS.map((b) => (
              <button
                key={b.label}
                onClick={() => onJumpToWindow?.(b.minute, b.weekday)}
                className="px-2 py-1.5 rounded-lg text-[10px] font-mono border border-slate-700 bg-slate-900/70 hover:border-cyan-400 hover:text-cyan-200 text-slate-300 text-left truncate transition-colors"
              >
                ⏱ {b.label}
              </button>
            ))}
          </div>
        </section>

        {/* Backlog Queue Status */}
        <section className="space-y-1.5">
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest">
            Backlog Queue Status
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="rounded bg-slate-900/70 border border-slate-800 py-1.5">
              <div className="text-[9px] font-mono text-cyan-300">READY</div>
              <div className="text-xs font-mono font-semibold text-slate-100">{backlog.queues.ready.length}</div>
            </div>
            <div className="rounded bg-slate-900/70 border border-slate-800 py-1.5">
              <div className="text-[9px] font-mono text-amber-300">REVIEW</div>
              <div className="text-xs font-mono font-semibold text-slate-100">{backlog.queues.needs_review.length}</div>
            </div>
            <div className="rounded bg-slate-900/70 border border-slate-800 py-1.5">
              <div className="text-[9px] font-mono text-emerald-300">DONE</div>
              <div className="text-xs font-mono font-semibold text-slate-100">{backlog.queues.done.length}</div>
            </div>
            <div className="rounded bg-slate-900/70 border border-slate-800 py-1.5">
              <div className="text-[9px] font-mono text-rose-300">FAILED</div>
              <div className="text-xs font-mono font-semibold text-slate-100">{backlog.queues.failed.length}</div>
            </div>
          </div>

          {backlog.queues.ready.length === 0 && backlog.queues.needs_review.length === 0 && backlog.queues.failed.length === 0 ? (
            <div className="text-[11px] font-mono text-emerald-300/90 py-1">
              ✓ Queue clear — {backlog.queues.done.length} tasks completed
            </div>
          ) : (
            [...backlog.queues.ready, ...backlog.queues.needs_review, ...backlog.queues.failed]
              .slice(0, 4)
              .map((t) => (
                <div key={t.key} className="rounded border border-slate-800/80 bg-slate-900/40 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px]">
                  <span className="text-slate-200 font-mono truncate">{t.key} · {t.title}</span>
                  <span className="text-cyan-300 font-mono shrink-0">{t.status}</span>
                </div>
              ))
          )}
        </section>

        <section className="space-y-1">
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest">
            Cron Triggers ({schedules.length})
          </div>
          {schedules.map((s) => (
            <div key={s.id} className="flex items-center justify-between text-[10px] text-slate-400 px-1">
              <span className="truncate">{s.name}</span>
              <span className="font-mono text-slate-500 shrink-0">{s.cadence}</span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
