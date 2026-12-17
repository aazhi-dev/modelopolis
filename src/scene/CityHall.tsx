/**
 * System Health & Telemetry Scorecard — read-only H key toggle.
 * Summarizes overall health, staffed Saeyon roles, infra spend, and OpenRouter talent market.
 */
import type { FreshnessBadge } from '../engine/cache';
import type { SystemWorldLayout, HealthStatus } from '../engine/systemMap';

export interface CityHallData {
  modelsTotal: number;
  guildsCount: number;
  saeyonSpendUsd: number | null;
  cfResources: { zones: number; workers: number; pages: number; d1: number; r2: number };
  cfCostUsd: number | null;
  awsResources: { ecsTasks: number; rdsInstances: number; s3Buckets: number; ec2Instances: number };
  awsCostUsd: number | null;
  collisionCount: number;
  overallHealth: HealthStatus;
  badge: FreshnessBadge;
}

interface Props {
  open: boolean;
  onClose: () => void;
  data: CityHallData;
  world: SystemWorldLayout;
  onForceRefresh: () => void;
  refreshing: boolean;
  onFocusNode?: (nodeId: string) => void;
}

function fmt(n: number | null, prefix = '$'): string {
  if (n === null) return '—';
  return `${prefix}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function BadgeChip({ badge }: { badge: FreshnessBadge }) {
  const color =
    badge.kind === 'live'
      ? 'text-emerald-300 border-emerald-700/80'
      : badge.kind === 'cached'
        ? 'text-amber-300 border-amber-700/80'
        : 'text-slate-300 border-slate-700';
  return (
    <span className={`text-[10px] font-mono tabular-nums border rounded px-1.5 py-0.5 ${color}`}>
      {badge.label}
    </span>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex justify-between items-center py-1 border-b border-slate-800/80 last:border-0">
      <span className="text-slate-400 text-xs">{label}</span>
      <span className={`text-xs font-mono tabular-nums ${accent ? 'text-cyan-300 font-medium' : 'text-slate-100'}`}>{value}</span>
    </div>
  );
}

export default function CityHall({ open, onClose, data, world, onForceRefresh, refreshing, onFocusNode }: Props) {
  if (!open) return null;
  const totalEst =
    (data.saeyonSpendUsd ?? 0) + (data.cfCostUsd ?? 0) + (data.awsCostUsd ?? 0);
  const roleNodes = world.nodes.filter((n) => n.hiredAssignment);

  return (
    <div
      className="absolute top-14 left-3 right-3 sm:left-4 sm:right-auto sm:w-72 md:w-80 z-30 bg-[#090d16]/94 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl pointer-events-auto max-h-[calc(100vh-13rem)] overflow-y-auto"
      role="dialog"
      aria-label="System Health scorecard"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 sticky top-0 bg-[#090d16]/95 backdrop-blur-md z-10">
        <span className="text-slate-100 text-sm font-semibold tracking-tight flex-1">🏛 System Health</span>
        <BadgeChip badge={data.badge} />
        <button
          onClick={onForceRefresh}
          disabled={refreshing}
          aria-label="Force refresh telemetry"
          title="Refresh Telemetry"
          className="ml-1 text-slate-400 hover:text-white disabled:opacity-40 text-xs font-mono border border-slate-700 rounded px-2 py-0.5 transition-colors"
        >
          {refreshing ? '…' : '↻'}
        </button>
        <button
          onClick={onClose}
          aria-label="Close System Health"
          className="ml-1 text-slate-400 hover:text-white text-sm px-1"
        >
          ✕
        </button>
      </div>

      <div className="px-4 py-3 space-y-3.5">
        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1">Saeyon Org & Burn</div>
          <Row
            label="System posture"
            value={data.overallHealth === 'healthy' ? '● Healthy' : data.overallHealth === 'warning' ? '▲ Attention' : '⚠ Alert'}
            accent
          />
          <Row label="Monthly AI spend" value={fmt(data.saeyonSpendUsd)} />
          <Row label="Total cloud + AI est." value={fmt(totalEst)} accent />
        </section>

        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1.5">Staffed Role Models</div>
          <div className="space-y-1">
            {roleNodes.map((n) => (
              <button
                key={n.id}
                onClick={() => onFocusNode?.(n.id)}
                className="w-full text-left flex items-center justify-between gap-2 rounded bg-slate-900/60 hover:bg-slate-800/70 border border-slate-800 px-2.5 py-1.5 transition-colors"
              >
                <span className="text-slate-300 text-[11px] truncate">{n.label.replace(' Bay', '')}</span>
                <span className="text-emerald-300 text-[10px] font-mono truncate max-w-[135px]">
                  {n.hiredAssignment!.primaryModelId.split('/')[1] ?? n.hiredAssignment!.primaryModelId}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1">Infrastructure</div>
          <Row label="Cloudflare Harbor" value={`${data.cfResources.zones}z · ${data.cfResources.workers}w · ${data.cfResources.pages}p (${fmt(data.cfCostUsd)})`} />
          <Row label="AWS Power Plant" value={`${data.awsResources.ecsTasks} ECS · ${data.awsResources.rdsInstances} RDS · ${data.awsResources.s3Buckets} S3 (${fmt(data.awsCostUsd)})`} />
        </section>

        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1">Talent & Transit</div>
          <Row label="OpenRouter Guilds" value={`${data.guildsCount} guilds (${data.modelsTotal} models)`} />
          <Row label="Schedule overlaps" value={data.collisionCount === 0 ? '✓ Clear' : `${data.collisionCount} windows`} accent={data.collisionCount > 0} />
        </section>
      </div>
    </div>
  );
}
