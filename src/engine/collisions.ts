import type { TrainSchedule, TrainOccurrence } from './trainScheduler';
import { expandOccurrences, parseCadence } from './trainScheduler';

export type CollisionKind = 'skyscraper' | 'district';

export interface StaggerSuggestion {
  scheduleId: string;
  offsetMinutes?: number;
  weekday?: number;
  reason: string;
}

export interface Collision {
  kind: CollisionKind;
  scheduleIds: string[];
  weekday: number;
  minuteWindow: [number, number];
  explanation: string;
  suggestions: StaggerSuggestion[];
}

export interface BurstWarning {
  scheduleId: string;
  cadence: string;
  intervalMinutes: number;
  message: string;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function buildSuggestions(occurrence: TrainOccurrence): StaggerSuggestion[] {
  const suggestions: StaggerSuggestion[] = [
    { scheduleId: occurrence.scheduleId, offsetMinutes: 15, reason: 'Add +15m offset to stagger departures' },
    { scheduleId: occurrence.scheduleId, offsetMinutes: 30, reason: 'Add +30m offset to stagger departures' },
  ];
  if (occurrence.cadenceType === 'weekly') {
    suggestions.push({
      scheduleId: occurrence.scheduleId,
      weekday: (occurrence.weekday + 1) % 7,
      reason: `Move to ${WEEKDAYS[(occurrence.weekday + 1) % 7]} to avoid the current window`,
    });
  }
  return suggestions;
}

function comboKey(kind: CollisionKind, weekday: number, ids: string[]): string {
  const sorted = ids.slice().sort();
  return `${kind}|${weekday}|${sorted.join(',')}`;
}

export function detectConflicts(schedules: TrainSchedule[]): Collision[] {
  const occurrences = schedules.flatMap((schedule) => expandOccurrences(schedule));
  const collisions: Collision[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < occurrences.length; i += 1) {
    const base = occurrences[i];
    for (let j = i + 1; j < occurrences.length; j += 1) {
      const compare = occurrences[j];
      if (base.weekday !== compare.weekday) continue;
      
      // Check if the two trains are within 15 minutes of each other
      // Simple difference check for 24-hour cycle
      const diff = Math.abs(base.minute - compare.minute);
      const timeDiff = Math.min(diff, 24 * 60 - diff);
      
      if (timeDiff > 15) continue;
      
      let kind: CollisionKind | null = null;
      if (base.skyscraper === compare.skyscraper) {
        kind = 'skyscraper';
      } else if (base.provider === compare.provider) {
        kind = 'district';
      }
      if (!kind) continue;
      
      const key = comboKey(kind, base.weekday, [base.scheduleId, compare.scheduleId]);
      if (seen.has(key)) continue;
      seen.add(key);
      
      // The window represents the time period where both trains are active
      const windowStart = Math.min(base.minute, compare.minute);
      const windowEnd = Math.max(base.minute, compare.minute);
      
      collisions.push({
        kind,
        scheduleIds: [base.scheduleId, compare.scheduleId],
        weekday: base.weekday,
        minuteWindow: [windowStart, windowEnd],
        explanation:
          kind === 'skyscraper'
            ? 'Multiple trains pass through the same skyscraper within 15 minutes.'
            : 'Multiple trains in the same provider district share an overlapping window.',
        suggestions: [...buildSuggestions(base), ...buildSuggestions(compare)],
      });
    }
  }

  return collisions;
}

export function detectBurstWarnings(schedules: TrainSchedule[]): BurstWarning[] {
  return schedules
    .map((schedule) => ({ schedule, parsed: parseCadence(schedule.cadence) }))
    .filter(({ parsed }) => parsed?.type === 'interval' && parsed.intervalMinutes === 15)
    .map(({ schedule, parsed }) => ({
      scheduleId: schedule.id,
      cadence: schedule.cadence,
      intervalMinutes: parsed?.intervalMinutes ?? 15,
      message: 'High-frequency Every 15m trains trigger the radar burst warning.',
    }));
}
