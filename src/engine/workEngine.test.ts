import { describe, it, expect } from 'vitest';
import { evaluateWorkState, DEFAULT_BACKLOG_TELEMETRY } from './workEngine';
import { DEFAULT_SYSTEM_SCHEDULES } from './systemMap';

describe('workEngine (strict idle & parallel tracks)', () => {
  it('stays completely idle with zero movement when no backlog task, planner run, schedule trigger, or replay is active', () => {
    // 02:15 IST = 135m on Thursday (no cron trigger firing)
    const state = evaluateWorkState({
      clockMinutes: 135,
      weekday: 4,
      schedules: DEFAULT_SYSTEM_SCHEDULES,
      backlog: DEFAULT_BACKLOG_TELEMETRY,
      simulateReplay: false,
    });
    expect(state.isSystemActive).toBe(false);
    expect(state.runningCount).toBe(0);
    expect(state.tracks).toHaveLength(3);
    expect(state.tracks.every((t) => !t.active)).toBe(true);
  });

  it('activates only the occupied parallel tracks when live backlog has in_progress tasks', () => {
    const busyBacklog = {
      ...DEFAULT_BACKLOG_TELEMETRY,
      maxParallelWorkers: 3,
      queues: {
        ...DEFAULT_BACKLOG_TELEMETRY.queues,
        in_progress: [
          { key: 'saeyon__021', title: 'Build widget', roleTier: 'standard' as const, modelId: 'anthropic/claude-sonnet-4', status: 'in_progress' as const },
          { key: 'saeyon__022', title: 'Verify logs', roleTier: 'routine' as const, modelId: 'deepseek/deepseek-chat', status: 'in_progress' as const },
        ],
      },
    };
    const state = evaluateWorkState({
      clockMinutes: 135,
      weekday: 4,
      schedules: DEFAULT_SYSTEM_SCHEDULES,
      backlog: busyBacklog,
    });
    expect(state.isSystemActive).toBe(true);
    expect(state.runningCount).toBe(2);
    expect(state.tracks[0].active).toBe(true);
    expect(state.tracks[0].job?.hiredModelId).toBe('anthropic/claude-sonnet-4');
    expect(state.tracks[1].active).toBe(true);
    expect(state.tracks[1].job?.hiredModelId).toBe('deepseek/deepseek-chat');
    expect(state.tracks[2].active).toBe(false);
  });

  it('activates exact scheduled job only during its trigger window', () => {
    const state = evaluateWorkState({
      clockMinutes: 515, // 08:35 IST hits Daily 08:30 Mail Triage
      weekday: 4,
      schedules: DEFAULT_SYSTEM_SCHEDULES,
      backlog: DEFAULT_BACKLOG_TELEMETRY,
    });
    expect(state.runningCount).toBeGreaterThanOrEqual(1);
    expect(state.tracks[0].job?.title).toContain('Mail Triage');
  });

  it('runs replay only when simulateReplay is explicitly enabled', () => {
    const replay = evaluateWorkState({
      clockMinutes: 135,
      weekday: 4,
      schedules: DEFAULT_SYSTEM_SCHEDULES,
      backlog: DEFAULT_BACKLOG_TELEMETRY,
      simulateReplay: true,
      replayPhase: 0.4,
    });
    expect(replay.isSystemActive).toBe(true);
    expect(replay.runningCount).toBe(2);
    expect(replay.tracks[2].active).toBe(false);
  });
});
