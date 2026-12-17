/**
 * Conflict List with labeled stagger chips + Apply to Saeyon.
 */
import { useState, useMemo } from 'react';
import type { Collision, StaggerSuggestion } from '../engine/collisions';
import type { TrainSchedule } from '../engine/trainScheduler';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function minuteLabel(m: number): string {
  const h = Math.floor(m / 60) % 24;
  const min = m % 60;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export interface StaggerEdit {
  scheduleId: string;
  offsetMinutes?: number;
  weekday?: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  collisions: Collision[];
  schedules: TrainSchedule[];
  onStaggerChange: (edits: StaggerEdit[]) => void;
  staggerEdits: StaggerEdit[];
  onApplyToSaeyon: (edits: StaggerEdit[]) => Promise<void>;
  applying: boolean;
  applyError: string | null;
}

function SuggestionChip({
  s,
  schedName,
  active,
  onToggle,
}: {
  s: StaggerSuggestion;
  schedName: string;
  active: boolean;
  onToggle: () => void;
}) {
  const shortSched = schedName.replace(/^sched-/i, '').split(' ')[0];
  const actionLabel =
    s.offsetMinutes !== undefined
      ? `+${s.offsetMinutes}m`
      : s.weekday !== undefined
        ? WEEKDAY_NAMES[s.weekday]
        : '?';

  return (
    <button
      onClick={onToggle}
      aria-pressed={active}
      title={`${schedName}: ${s.reason}`}
      className={[
        'px-2 py-1 rounded text-[11px] font-mono border transition-colors cursor-pointer select-none',
        active
          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
          : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white',
      ].join(' ')}
    >
      <span className="text-slate-400 mr-1">{shortSched}</span>
      <span className="font-semibold">{actionLabel}</span>
    </button>
  );
}

function ConflictCard({
  collision,
  scheduleNames,
  staggerEdits,
  onToggleSuggestion,
}: {
  collision: Collision;
  scheduleNames: Map<string, string>;
  staggerEdits: StaggerEdit[];
  onToggleSuggestion: (edit: StaggerEdit) => void;
}) {
  const hasEdit = collision.suggestions.some((s) =>
    staggerEdits.some((e) => e.scheduleId === s.scheduleId),
  );
  const displaySchedules = collision.scheduleIds.map((id) => scheduleNames.get(id) ?? id);

  return (
    <div
      className={[
        'rounded-lg border px-3 py-2.5 space-y-2',
        hasEdit ? 'border-emerald-700/80 bg-emerald-950/25' : 'border-slate-800 bg-slate-900/60',
      ].join(' ')}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={`text-[10px] font-mono uppercase rounded px-1.5 py-0.5 ${collision.kind === 'skyscraper' ? 'text-rose-300 bg-rose-950/70' : 'text-amber-300 bg-amber-950/70'}`}
        >
          {collision.kind === 'skyscraper' ? '⚠ same model' : '◈ same provider'}
        </span>
        <span className="text-slate-400 text-[10px] font-mono tabular-nums">
          {WEEKDAY_NAMES[collision.weekday]} {minuteLabel(collision.minuteWindow[0])}–{minuteLabel(collision.minuteWindow[1])}
        </span>
        {hasEdit && <span className="ml-auto text-emerald-300 text-[10px] font-mono">✓ staged</span>}
      </div>

      <div className="text-slate-200 text-xs font-medium leading-snug">
        {displaySchedules.join(' vs ')}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {collision.suggestions.map((s, i) => {
          const edit: StaggerEdit = {
            scheduleId: s.scheduleId,
            offsetMinutes: s.offsetMinutes,
            weekday: s.weekday,
          };
          const active = staggerEdits.some(
            (e) =>
              e.scheduleId === s.scheduleId &&
              e.offsetMinutes === s.offsetMinutes &&
              e.weekday === s.weekday,
          );
          return (
            <SuggestionChip
              key={i}
              s={s}
              schedName={scheduleNames.get(s.scheduleId) ?? s.scheduleId}
              active={active}
              onToggle={() => onToggleSuggestion(edit)}
            />
          );
        })}
      </div>
    </div>
  );
}

export default function ConflictList({
  open,
  onClose,
  collisions,
  schedules,
  onStaggerChange,
  staggerEdits,
  onApplyToSaeyon,
  applying,
  applyError,
}: Props) {
  const [applySuccess, setApplySuccess] = useState(false);

  const scheduleNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of schedules) {
      map.set(s.id, s.name);
    }
    return map;
  }, [schedules]);

  if (!open) return null;

  const toggleSuggestion = (edit: StaggerEdit) => {
    const idx = staggerEdits.findIndex(
      (e) =>
        e.scheduleId === edit.scheduleId &&
        e.offsetMinutes === edit.offsetMinutes &&
        e.weekday === edit.weekday,
    );
    const next =
      idx >= 0
        ? staggerEdits.filter((_, i) => i !== idx)
        : [...staggerEdits, edit];
    onStaggerChange(next);
    setApplySuccess(false);
  };

  const handleApply = async () => {
    setApplySuccess(false);
    await onApplyToSaeyon(staggerEdits);
    setApplySuccess(true);
  };

  const resolvedCount = collisions.filter((c) =>
    c.suggestions.some((s) =>
      staggerEdits.some((e) => e.scheduleId === s.scheduleId),
    ),
  ).length;

  return (
    <div
      className="absolute top-14 left-3 right-3 sm:left-auto sm:right-4 sm:w-80 z-30 bg-[#090d16]/92 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl pointer-events-auto flex flex-col max-h-[calc(100vh-13rem)]"
      role="dialog"
      aria-label="Conflict list"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 shrink-0">
        <span className="text-slate-100 text-sm font-semibold tracking-tight flex-1">
          ⚡ Conflict Radar
        </span>
        {collisions.length > 0 && (
          <span className="text-rose-300 text-xs font-mono tabular-nums">{collisions.length} conflict{collisions.length !== 1 ? 's' : ''}</span>
        )}
        <button onClick={onClose} aria-label="Close conflict list" className="text-slate-400 hover:text-white text-sm px-1">
          ✕
        </button>
      </div>

      <div className="overflow-y-auto flex-1 px-3 py-3 space-y-2.5">
        {collisions.length === 0 ? (
          <div className="text-center py-6 text-emerald-300 text-xs font-mono">✓ No schedule conflicts detected</div>
        ) : (
          <>
            <div className="text-slate-400 text-[11px] mb-1">
              Tap stagger chips to offset schedules. {resolvedCount}/{collisions.length} covered.
            </div>
            {collisions.map((c, i) => (
              <ConflictCard
                key={i}
                collision={c}
                scheduleNames={scheduleNames}
                staggerEdits={staggerEdits}
                onToggleSuggestion={toggleSuggestion}
              />
            ))}
          </>
        )}
      </div>

      {collisions.length > 0 && (
        <div className="px-3 pb-3 pt-2.5 border-t border-slate-800 shrink-0 space-y-1.5">
          {applyError && (
            <div className="text-rose-300 text-[11px] font-mono">{applyError}</div>
          )}
          {applySuccess && (
            <div className="text-emerald-300 text-[11px] font-mono">✓ Stagger edits sent to Saeyon</div>
          )}
          <button
            onClick={handleApply}
            disabled={applying || staggerEdits.length === 0}
            className="w-full py-2 rounded-lg text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 transition-colors"
            aria-label="Apply stagger edits to Saeyon"
          >
            {applying ? 'Applying…' : `Apply to Saeyon (${staggerEdits.length} edit${staggerEdits.length !== 1 ? 's' : ''})`}
          </button>
        </div>
      )}
    </div>
  );
}
