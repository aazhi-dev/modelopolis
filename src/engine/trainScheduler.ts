const WEEKDAYS = {
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
  sunday: 0,
} as const;

type WeekdayName = keyof typeof WEEKDAYS;

type CadenceType = 'daily' | 'weekly' | 'interval' | 'cron';

export interface TrainSchedule {
  id: string;
  name: string;
  station: string;
  skyscraper: string;
  provider: string;
  cadence: string;
}

export interface ParsedCadence {
  type: CadenceType;
  minutesOfDay: number[];
  weekdays: number[];
  intervalMinutes?: number;
  cron?: string;
}

function ensureSortedUnique(values: number[]): number[] {
  return Array.from(new Set(values.filter((n) => Number.isFinite(n) && n >= 0 && n < 1440))).sort((a, b) => a - b);
}

function expandWeekday(name: string): number | null {
  const normalized = name.toLowerCase().replace(/s$/g, '');
  if (normalized in WEEKDAYS) {
    return WEEKDAYS[normalized as WeekdayName];
  }
  return null;
}

function buildOccurrenceRange(intervalMinutes: number): number[] {
  if (!Number.isFinite(intervalMinutes) || intervalMinutes <= 0) return [];
  const occurrences: number[] = [];
  for (let minute = 0; minute < 24 * 60; minute += intervalMinutes) {
    occurrences.push(minute);
  }
  if (occurrences[occurrences.length - 1] !== 24 * 60 - (24 * 60) % intervalMinutes) {
    const remainder = (24 * 60) % intervalMinutes;
    if (remainder > 0 && occurrences.length && occurrences[occurrences.length - 1] + remainder < 24 * 60) {
      occurrences.push(occurrences[occurrences.length - 1] + remainder);
    }
  }
  return ensureSortedUnique(occurrences);
}

function parseCronField(field: string, min: number, max: number): number[] {
  if (field === '*') return Array.from({ length: max - min + 1 }, (_, i) => i + min);
  const chunks = field.split(',').map((chunk) => chunk.trim()).filter(Boolean);
  const values = new Set<number>();
  for (const chunk of chunks) {
    if (chunk.startsWith('*/')) {
      const step = Number(chunk.slice(2));
      if (!Number.isFinite(step) || step <= 0) continue;
      for (let i = min; i <= max; i += step) {
        values.add(i);
      }
      continue;
    }
    const num = Number(chunk);
    if (Number.isFinite(num) && num >= min && num <= max) values.add(Math.floor(num));
  }
  return ensureSortedUnique(Array.from(values));
}

function parseCronExpression(cadence: string): ParsedCadence | null {
  const segments = cadence.trim().split(/\s+/);
  if (segments.length !== 5) return null;
  const [minuteField, hourField, dayField, monthField, weekdayField] = segments;
  if (dayField !== '*' || monthField !== '*') return null;
  const minutes = parseCronField(minuteField, 0, 59);
  const hours = parseCronField(hourField, 0, 23);
  const weekdays = weekdayField === '*' ? [0, 1, 2, 3, 4, 5, 6] : parseCronField(weekdayField, 0, 6);
  if (!minutes.length || !hours.length || !weekdays.length) return null;
  const minuteOfDay = ensureSortedUnique(
    minutes.flatMap((minute) => hours.map((hour) => hour * 60 + minute)).filter((value) => value >= 0 && value < 24 * 60),
  );
  return {
    type: 'cron',
    minutesOfDay: minuteOfDay,
    weekdays,
    cron: cadence,
  };
}

export function parseCadence(cadence: string): ParsedCadence | null {
  const trimmed = cadence.trim();
  const dailyMatch = trimmed.match(/^Daily\s+([01]?\d|2[0-3]):([0-5]\d)$/i);
  if (dailyMatch) {
    const minute = Number(dailyMatch[1]) * 60 + Number(dailyMatch[2]);
    return { type: 'daily', minutesOfDay: [minute], weekdays: [0, 1, 2, 3, 4, 5, 6] };
  }
  const weeklyMatch = trimmed.match(/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)s?\s+([01]?\d|2[0-3]):([0-5]\d)$/i);
  if (weeklyMatch) {
    const day = expandWeekday(weeklyMatch[1]);
    if (day === null) return null;
    const minute = Number(weeklyMatch[2]) * 60 + Number(weeklyMatch[3]);
    return { type: 'weekly', minutesOfDay: [minute], weekdays: [day] };
  }
  const intervalMatch = trimmed.match(/^Every\s+(\d+)([mh])$/i);
  if (intervalMatch) {
    const step = Number(intervalMatch[1]);
    const unit = intervalMatch[2].toLowerCase();
    const minutes = unit === 'h' ? step * 60 : step;
    return { type: 'interval', minutesOfDay: buildOccurrenceRange(minutes), weekdays: [0, 1, 2, 3, 4, 5, 6], intervalMinutes: minutes };
  }
  const cron = parseCronExpression(trimmed);
  if (cron) return cron;
  return null;
}

export interface TrainOccurrence {
  scheduleId: string;
  station: string;
  skyscraper: string;
  provider: string;
  minute: number;
  weekday: number;
  cadenceType: CadenceType;
  intervalMinutes?: number;
  cadenceLabel: string;
}

export function expandOccurrences(schedule: TrainSchedule): TrainOccurrence[] {
  const parsed = parseCadence(schedule.cadence);
  if (!parsed) return [];
  const weekdays = parsed.weekdays;
  const occurrences: TrainOccurrence[] = [];
  for (const weekday of weekdays) {
    for (const minute of parsed.minutesOfDay) {
      occurrences.push({
        scheduleId: schedule.id,
        station: schedule.station,
        skyscraper: schedule.skyscraper,
        provider: schedule.provider,
        minute,
        weekday,
        cadenceType: parsed.type,
        intervalMinutes: parsed.intervalMinutes,
        cadenceLabel: schedule.cadence,
      });
    }
  }
  return occurrences;
}

export interface RailCheckpoint {
  label: string;
  minute: number;
}

export interface RailSpline {
  scheduleId: string;
  station: string;
  skyscraper: string;
  provider: string;
  weekday: number;
  departure: number;
  checkpoints: [RailCheckpoint, RailCheckpoint, RailCheckpoint];
}

export function buildRailSplines(schedules: TrainSchedule[]): RailSpline[] {
  const splines: RailSpline[] = [];
  for (const schedule of schedules) {
    const occurrences = expandOccurrences(schedule);
    for (const occurrence of occurrences) {
      // For a 24h rail spline, we need to calculate time progression:
      // Data Station -> Model Skyscraper (5 minutes later) -> ntfy tower (10 minutes later)
      const stationMinute = occurrence.minute;
      const skyscraperMinute = (occurrence.minute + 5) % (24 * 60);
      const ntfyMinute = (occurrence.minute + 10) % (24 * 60);
      
      splines.push({
        scheduleId: occurrence.scheduleId,
        station: occurrence.station,
        skyscraper: occurrence.skyscraper,
        provider: occurrence.provider,
        weekday: occurrence.weekday,
        departure: occurrence.minute,
        checkpoints: [
          { label: occurrence.station, minute: stationMinute },
          { label: occurrence.skyscraper, minute: skyscraperMinute },
          { label: `${occurrence.skyscraper} → ntfy tower`, minute: ntfyMinute },
        ],
      });
    }
  }
  return splines;
}

export function formatMinute(minute: number): string {
  const hours = Math.floor(minute / 60) % 24;
  const mins = minute % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')} IST`;
}
