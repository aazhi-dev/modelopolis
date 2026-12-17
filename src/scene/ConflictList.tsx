/**
 * Conflict List with drag-stagger simulator + Apply to Saeyon.
 * Shows radar conflicts; allows dragging a schedule +15m/+30m/weekday to resolve.
 * "Apply to Saeyon" POSTs to /api/saeyon-schedule.
 */
import { useState } from 'react';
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
  /** called when user drags/shifts — parent updates stager state */
  onStaggerChange: (edits: StaggerEdit[]) => void;
  staggerEdits: StaggerEdit[];
  /** POST to Saeyon API */
  onApplyToSaeyon: (edits: StaggerEdit[]) => Promise<void>;
  applying: boolean;
  applyError: string | null;
}

function SuggestionChip({
  s,
  active,
  onToggle,
}: {
  s: StaggerSuggestion;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      aria-pressed={active}
      title={s.reason}
      className={[
        'px-1.5 py-0.5 rounded text-[10px] font-mono border transition-colors cursor-pointer select-none',
        active
          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
          : 'bg-black/60 border-neutral-700 text-neutral-500 hover:border-neutral-500 hover:text-neutral-200',
      ].join(' ')}
    >
      {s.offsetMinutes !== undefined ? `+${s.offsetMinutes}m` : s.weekday !== undefined ? WEEKDAY_NAMES[s.weekday] : '?'}
    </button>
  );
}

function ConflictCard({
  collision,
  staggerEdits,
  onToggleSuggestion,
}: {
  collision: Collision;
  staggerEdits: StaggerEdit[];
  onToggleSuggestion: (edit: StaggerEdit) => void;
}) {
  const hasEdit = collision.suggestions.some((s) =>
    staggerEdits.some((e) => e.scheduleId === s.scheduleId),
  );
  return (
    <div
      className={[
        'rounded border px-3 py-2 space-y-1.5',
        hasEdit ? 'border-emerald-800 bg-emerald-950/20' : 'border-neutral-800 bg-black/40',
      ].join(' ')}
    >
      {/* Header */}
      <div className="flex items-center gap-1.5">
        <span
          className={`text-[10px] font-mono uppercase rounded px-1 ${collision.kind === 'skyscraper' ? 'text-rose-400 bg-rose-950/40' : 'text-amber-400 bg-amber-950/40'}`}
        >
          {collision.kind === 'skyscraper' ? '⚠ skyscraper' : '◈ district'}
        </span>
        <span className="text-neutral-500 text-[10px] font-mono tabular-nums">
          {WEEKDAY_NAMES[collision.weekday]} {minuteLabel(collision.minuteWindow[0])}–{minuteLabel(collision.minuteWindow[1])}
        </span>
        {hasEdit && <span className="ml-auto text-emerald-400 text-[10px]">✓ staged</span>}
      </div>

      {/* Schedule IDs */}
      <div className="text-neutral-400 text-[10px] font-mono truncate">
        {collision.scheduleIds.join(' · ')}
      </div>

      {/* Stagger chips — drag-style: click to toggle edit */}
      <div className="flex flex-wrap gap-1">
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
  schedules: _schedules,
  onStaggerChange,
  staggerEdits,
  onApplyToSaeyon,
  applying,
  applyError,
}: Props) {
  const [applySuccess, setApplySuccess] = useState(false);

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
      staggerEdits.some(
        (e) => e.scheduleId === s.scheduleId,
      ),
    ),
  ).length;

  return (
    <div
      className="absolute top-12 right-4 z-30 w-80 bg-[#0B0B0B] border border-[#242424] rounded-lg shadow-2xl pointer-events-auto flex flex-col max-h-[80vh]"
      role="dialog"
      aria-label="Conflict list"
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#242424] shrink-0">
        <span className="text-neutral-100 text-sm font-semibold tracking-tight flex-1">
          ⚡ Conflict Radar
        </span>
        {collisions.length > 0 && (
          <span className="text-rose-400 text-xs font-mono tabular-nums">{collisions.length} conflict{collisions.length !== 1 ? 's' : ''}</span>
        )}
        <button onClick={onClose} aria-label="Close conflict list" className="text-neutral-500 hover:text-neutral-200 text-sm">
          ✕
        </button>
      </div>

      {/* Body */}
      <div className="overflow-y-auto flex-1 px-3 py-3 space-y-2">
        {collisions.length === 0 ? (
          <div className="text-center py-6 text-emerald-400 text-xs font-mono">✓ No conflicts detected</div>
        ) : (
          <>
            <div className="text-neutral-600 text-[10px] mb-1">
              Click chips to stage stagger edits. {resolvedCount}/{collisions.length} resolved.
            </div>
            {collisions.map((c, i) => (
              <ConflictCard
                key={i}
                collision={c}
                staggerEdits={staggerEdits}
                onToggleSuggestion={toggleSuggestion}
              />
            ))}
          </>
        )}
      </div>

      {/* Footer — Apply to Saeyon */}
      {collisions.length > 0 && (
        <div className="px-3 pb-3 pt-2 border-t border-[#242424] shrink-0 space-y-1.5">
          {applyError && (
            <div className="text-rose-400 text-[10px] font-mono">{applyError}</div>
          )}
          {applySuccess && (
            <div className="text-emerald-400 text-[10px] font-mono">✓ Applied to Saeyon</div>
          )}
          <button
            onClick={handleApply}
            disabled={applying || staggerEdits.length === 0}
            className="w-full py-1.5 rounded text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed text-black transition-colors"
            aria-label="Apply stagger edits to Saeyon"
          >
            {applying ? 'Applying…' : `Apply to Saeyon (${staggerEdits.length} edit${staggerEdits.length !== 1 ? 's' : ''})`}
          </button>
        </div>
      )}
    </div>
  );
}
