/**
 * Precise Work & Parallel Worker Track Engine (Modelopolis V4):
 * - NO phantom continuous loops when nothing is running!
 * - Movement occurs ONLY when:
 *   (1) Live Saeyon /api/backlog has `in_progress` tasks or `plannerActive === true`, OR
 *   (2) The 24h Scrubber hits an exact scheduled cron firing window, OR
 *   (3) The user explicitly turns on "Simulate Backlog Rush" replay mode.
 * - Maps parallel worker execution strictly onto Tracks 1..N (default maxParallelWorkers = 3),
 *   tracking exact task ID, role tier, hired model, and fulfillment stage.
 */
import type { TrainSchedule } from './trainScheduler';
import { parseCadence } from './trainScheduler';
import { resolveGuildId, type HiredModelAssignment, DEFAULT_ASSIGNMENTS } from './systemMap';

export type QueueStatus = 'ready' | 'in_progress' | 'needs_review' | 'done' | 'failed';
export type WorkStageId = 'intake' | 'track-exec' | 'model-call' | 'gate-deliver';

export interface BacklogTaskItem {
  key: string;
  title: string;
  roleTier: HiredModelAssignment['tier'];
  modelId: string;
  status: QueueStatus;
  trackIndex?: number;
}

export interface BacklogTelemetry {
  maxParallelWorkers: number;
  plannerActive: boolean;
  queues: Record<QueueStatus, BacklogTaskItem[]>;
}

export const DEFAULT_BACKLOG_TELEMETRY: BacklogTelemetry = {
  maxParallelWorkers: 3,
  plannerActive: false,
  queues: {
    ready: [],
    in_progress: [],
    needs_review: [],
    done: [
      { key: 'modelopolis__007', title: 'Live snapshot & HUD telemetry', roleTier: 'standard', modelId: 'anthropic/claude-sonnet-4', status: 'done' },
      { key: 'modelopolis__006', title: 'Cost estimator & gauges', roleTier: 'standard', modelId: 'anthropic/claude-sonnet-4', status: 'done' },
      { key: 'modelopolis__005', title: 'Three.js 3D campus renderer', roleTier: 'complex', modelId: 'anthropic/claude-opus-4', status: 'done' },
      { key: 'modelopolis__004', title: 'Schedule collision engine', roleTier: 'standard', modelId: 'anthropic/claude-sonnet-4', status: 'done' },
      { key: 'modelopolis__003', title: 'Deterministic layout engine', roleTier: 'standard', modelId: 'anthropic/claude-sonnet-4', status: 'done' },
      { key: 'modelopolis__002', title: 'OpenRouter 12h cache engine', roleTier: 'routine', modelId: 'deepseek/deepseek-chat', status: 'done' },
      { key: 'modelopolis__001', title: 'Modelopolis core setup', roleTier: 'routine', modelId: 'deepseek/deepseek-chat', status: 'done' },
    ],
    failed: [],
  },
};

export interface ParallelTrackState {
  trackIndex: number; // 0..maxParallelWorkers-1
  trackLabel: string; // Track 1..N
  active: boolean;
  job: ActiveWorkJob | null;
}

export interface ActiveWorkJob {
  id: string;
  title: string;
  originKind: 'live-worker' | 'planner-backlog' | 'schedule' | 'replay';
  originLabel: string;
  trackIndex: number;
  roleTier: HiredModelAssignment['tier'];
  roleLabel: string;
  hiredModelId: string;
  guildId: string;
  progress: number;
  currentStageIndex: number;
  stageLabel: string;
}

export interface WorkSnapshot {
  isSystemActive: boolean;
  plannerActive: boolean;
  maxParallelWorkers: number;
  runningCount: number;
  tracks: ParallelTrackState[];
  activeJobs: ActiveWorkJob[];
  backlog: BacklogTelemetry;
}

const ROLE_BY_TIER: Record<HiredModelAssignment['tier'], string> = {
  routine: 'Routine Worker',
  standard: 'Standard Worker',
  complex: 'Complex Worker',
  planner: 'Planner Orchestrator',
  specialty: 'Command Chat',
};

function inferTier(sched: TrainSchedule): HiredModelAssignment['tier'] {
  const s = `${sched.name} ${sched.station} ${sched.skyscraper}`.toLowerCase();
  if (/auto|improve|opus|complex|architect|3d/.test(s)) return 'complex';
  if (/career|doc|standard|sonnet|gpt-4o|refactor/.test(s)) return 'standard';
  if (/kaavalan/.test(s)) return 'planner';
  return 'routine';
}

export interface EvaluateWorkOptions {
  clockMinutes: number;
  weekday: number;
  schedules: TrainSchedule[];
  assignments?: HiredModelAssignment[];
  backlog?: BacklogTelemetry;
  /** True only when user explicitly asks to replay a simulated backlog rush */
  simulateReplay?: boolean;
  replayPhase?: number;
}

const REPLAY_TASKS: Array<{
  id: string;
  title: string;
  originLabel: string;
  tier: HiredModelAssignment['tier'];
  offset: number;
}> = [
  { id: 'sim-t1', title: 'saeyon__012 · Model Watch Diff', originLabel: 'Planner Ready Rack', tier: 'routine', offset: 0.05 },
  { id: 'sim-t2', title: 'modelopolis__009 · Track HUD', originLabel: 'Planner Ready Rack', tier: 'standard', offset: 0.38 },
];

export function evaluateWorkState(opts: EvaluateWorkOptions): WorkSnapshot {
  const assignments = opts.assignments ?? DEFAULT_ASSIGNMENTS;
  const backlog = opts.backlog ?? DEFAULT_BACKLOG_TELEMETRY;
  const maxTracks = Math.max(1, Math.min(8, backlog.maxParallelWorkers || 3));

  const assignForTier = (tier: HiredModelAssignment['tier']) =>
    assignments.find((a) => a.tier === tier) ?? DEFAULT_ASSIGNMENTS.find((a) => a.tier === tier)!;

  const activeJobs: ActiveWorkJob[] = [];

  const stageLabelFor = (idx: number, roleLabel: string, modelId: string): string => {
    const shortModel = modelId.split('/')[1] ?? modelId;
    if (idx === 0) return `Planner staging -> Track`;
    if (idx === 1) return `${roleLabel} running`;
    if (idx === 2) return `Calling ${shortModel}`;
    return `PRReviewer Gate -> Done`;
  };

  // 1. Live in_progress tasks from real Saeyon /api/backlog
  const inProgress = backlog.queues.in_progress ?? [];
  inProgress.slice(0, maxTracks).forEach((item, idx) => {
    const trackIdx = item.trackIndex ?? idx;
    const modelId = item.modelId || assignForTier(item.roleTier).primaryModelId;
    const gKey = resolveGuildId(modelId, modelId.endsWith(':free'));
    const roleLabel = ROLE_BY_TIER[item.roleTier] ?? 'Worker';
    const progress = ((opts.replayPhase ?? 0) + idx * 0.27) % 1;
    const stageIdx = Math.min(3, Math.floor(progress * 4));
    activeJobs.push({
      id: item.key,
      title: `${item.key} · ${item.title}`,
      originKind: 'live-worker',
      originLabel: 'Backlog Queue',
      trackIndex: trackIdx % maxTracks,
      roleTier: item.roleTier,
      roleLabel,
      hiredModelId: modelId,
      guildId: `guild-${gKey}`,
      progress,
      currentStageIndex: stageIdx,
      stageLabel: stageLabelFor(stageIdx, roleLabel, modelId),
    });
  });

  // 2. Live Planner Backlog Generation (ONLY if Planner is actively queuing tasks)
  if (backlog.plannerActive && activeJobs.length === 0) {
    const modelId = assignForTier('planner').primaryModelId;
    const gKey = resolveGuildId(modelId, modelId.endsWith(':free'));
    const progress = (opts.replayPhase ?? 0.25) % 1;
    activeJobs.push({
      id: 'planner-backlog-staging',
      title: 'Planner decomposing spec -> Ready Rack',
      originKind: 'planner-backlog',
      originLabel: 'Command Spire -> Planner',
      trackIndex: 0,
      roleTier: 'planner',
      roleLabel: 'Planner Orchestrator',
      hiredModelId: modelId,
      guildId: `guild-${gKey}`,
      progress,
      currentStageIndex: 0,
      stageLabel: 'Planner setting up backlog crates',
    });
  }

  // 3. Exact Scheduled Cron Firing Windows (ONLY inside true trigger duration)
  for (const s of opts.schedules) {
    if (activeJobs.length >= maxTracks) break;
    const parsed = parseCadence(s.cadence);
    if (!parsed || !parsed.weekdays.includes(opts.weekday)) continue;

    const tier = inferTier(s);
    const assign = assignForTier(tier);
    const modelId = s.skyscraper || assign.primaryModelId;
    const gKey = resolveGuildId(modelId, modelId.endsWith(':free'));
    const duration = tier === 'complex' ? 30 : 20;

    for (const trig of parsed.minutesOfDay) {
      const elapsed = (opts.clockMinutes - trig + 1440) % 1440;
      if (elapsed >= 0 && elapsed < duration) {
        // Pick first free track slot
        const used = new Set(activeJobs.map((j) => j.trackIndex));
        let freeTrack = 0;
        while (used.has(freeTrack) && freeTrack < maxTracks) freeTrack++;
        if (freeTrack >= maxTracks) break;

        const progress = elapsed / duration;
        const stageIdx = Math.min(3, Math.floor(progress * 4));
        const roleLabel = ROLE_BY_TIER[tier];
        activeJobs.push({
          id: `sched-${s.id}-${trig}`,
          title: s.name,
          originKind: 'schedule',
          originLabel: `${s.station} (${s.cadence})`,
          trackIndex: freeTrack,
          roleTier: tier,
          roleLabel,
          hiredModelId: modelId,
          guildId: `guild-${gKey}`,
          progress,
          currentStageIndex: stageIdx,
          stageLabel: stageLabelFor(stageIdx, roleLabel, modelId),
        });
        break;
      }
    }
  }

  // 4. Explicit Replay Simulation (ONLY when simulateReplay === true — fills free tracks)
  let plannerSimulating = backlog.plannerActive;
  if (opts.simulateReplay) {
    plannerSimulating = true;
    for (const t of REPLAY_TASKS) {
      if (activeJobs.length >= maxTracks) break;
      const used = new Set(activeJobs.map((j) => j.trackIndex));
      let freeTrack = 0;
      while (used.has(freeTrack) && freeTrack < maxTracks) freeTrack++;
      if (freeTrack >= maxTracks) break;

      const modelId = assignForTier(t.tier).primaryModelId;
      const gKey = resolveGuildId(modelId, modelId.endsWith(':free'));
      const progress = ((opts.replayPhase ?? 0) + t.offset) % 1;
      const stageIdx = Math.min(3, Math.floor(progress * 4));
      const roleLabel = ROLE_BY_TIER[t.tier];
      activeJobs.push({
        id: t.id,
        title: t.title,
        originKind: 'replay',
        originLabel: 'Simulated Backlog Rush',
        trackIndex: freeTrack,
        roleTier: t.tier,
        roleLabel,
        hiredModelId: modelId,
        guildId: `guild-${gKey}`,
        progress,
        currentStageIndex: stageIdx,
        stageLabel: stageLabelFor(stageIdx, roleLabel, modelId),
      });
    }
  }

  // Build Parallel Track Slots 1..N showing exact occupancy
  const tracks: ParallelTrackState[] = Array.from({ length: maxTracks }, (_, i) => {
    const job = activeJobs.find((j) => j.trackIndex === i) ?? null;
    return {
      trackIndex: i,
      trackLabel: `Track ${i + 1}`,
      active: job !== null,
      job,
    };
  });

  return {
    isSystemActive: activeJobs.length > 0 || plannerSimulating,
    plannerActive: plannerSimulating,
    maxParallelWorkers: maxTracks,
    runningCount: activeJobs.length,
    tracks,
    activeJobs,
    backlog,
  };
}
