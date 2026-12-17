import { describe, expect, it } from 'vitest';
import { buildRailSplines, expandOccurrences, formatMinute, parseCadence, TrainSchedule } from './trainScheduler';

describe('trainScheduler parsing', () => {
  it('handles Daily HH:MM', () => {
    const parsed = parseCadence('Daily 08:30');
    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('daily');
    expect(parsed?.minutesOfDay).toEqual([510]);
    expect(parsed?.weekdays).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('handles Weekdays HH:MM', () => {
    const parsed = parseCadence('Mondays 09:15');
    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('weekly');
    expect(parsed?.minutesOfDay).toEqual([555]);
    expect(parsed?.weekdays).toEqual([1]);
  });

  it('parses Every Nm interval', () => {
    const parsed = parseCadence('Every 15m');
    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('interval');
    expect(parsed?.intervalMinutes).toBe(15);
    expect(parsed?.minutesOfDay?.length).toBeGreaterThan(90);
  });

  it('parses cron expressions within 24h', () => {
    const parsed = parseCadence('0 6,18 * * *');
    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('cron');
    expect(parsed?.minutesOfDay).toEqual([360, 1080]);
    expect(parsed?.weekdays).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe('trainScheduler splines', () => {
  const sample: TrainSchedule = {
    id: 's1',
    name: 'Gmail Depot',
    station: 'Gmail Depot',
    skyscraper: 'Inbox Tower',
    provider: 'anthropic',
    cadence: 'Daily 08:30',
  };

  it('expands to daily occurrences for all weekdays', () => {
    const occurrences = expandOccurrences(sample);
    expect(occurrences.length).toBe(7);
    expect(occurrences.every((occ) => occ.minute === 510 && occ.skyscraper === 'Inbox Tower')).toBe(true);
  });

  it('builds rail splines with Data Station → Skyscraper → ntfy tower', () => {
    const splines = buildRailSplines([sample]);
    expect(splines.length).toBe(7);
    const spline = splines[0];
    expect(spline.checkpoints[0].label).toBe('Gmail Depot');
    expect(spline.checkpoints[1].label).toBe('Inbox Tower');
    expect(spline.checkpoints[2].label).toBe('Inbox Tower → ntfy tower');
    expect(formatMinute(spline.departure)).toBe('08:30 IST');
  });
});
