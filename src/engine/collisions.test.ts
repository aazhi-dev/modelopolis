import { describe, expect, it } from 'vitest';
import { detectBurstWarnings, detectConflicts } from './collisions';
import type { TrainSchedule } from './trainScheduler';

describe('collisions detection', () => {
  const schedules: TrainSchedule[] = [
    { id: 'gmail', name: 'Gmail Depot', station: 'Gmail Depot', skyscraper: 'Model X', provider: 'anthropic', cadence: 'Mondays 08:30' },
    { id: 'calendar', name: 'Calendar Central', station: 'Calendar Central', skyscraper: 'Model X', provider: 'anthropic', cadence: 'Mondays 08:35' },
    { id: 'news', name: 'News Yard', station: 'News Yard', skyscraper: 'Model Y', provider: 'anthropic', cadence: 'Mondays 08:40' },
    { id: 'auto', name: 'Auto Improve', station: 'Auto-Improve Yard', skyscraper: 'Model Z', provider: 'anthropic', cadence: 'Every 15m' },
  ];

  it('flags skyscraper and district overlaps within the 15m window', () => {
    const conflicts = detectConflicts(schedules);
    expect(conflicts.length).toBeGreaterThanOrEqual(2);
    const skyscraperConflict = conflicts.find((c) => c.kind === 'skyscraper' && c.scheduleIds.includes('gmail'));
    expect(skyscraperConflict).toBeDefined();
    expect(skyscraperConflict?.weekday).toBe(1);
    const districtConflict = conflicts.find((c) => c.kind === 'district' && c.scheduleIds.includes('news'));
    expect(districtConflict).toBeDefined();
    expect(districtConflict?.suggestions.length).toBeGreaterThanOrEqual(2);
  });

  it('emits burst warnings for Every 15m trains', () => {
    const warnings = detectBurstWarnings(schedules);
    expect(warnings).toEqual([
      expect.objectContaining({ scheduleId: 'auto', intervalMinutes: 15, cadence: 'Every 15m' }),
    ]);
  });
});
