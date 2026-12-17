/**
 * City Hall Scorecard — H key toggles.
 * Shows models count, Saeyon spend, CF resources/cost, AWS resources/cost, collision count.
 */
import type { FreshnessBadge } from '../engine/cache';

export interface CityHallData {
  modelsTotal: number;
  saeyonSpendUsd: number | null;
  cfResources: { zones: number; workers: number; pages: number; d1: number; r2: number };
  cfCostUsd: number | null;
  awsResources: { ecsTasks: number; rdsInstances: number; s3Buckets: number; ec2Instances: number };
  awsCostUsd: number | null;
  collisionCount: number;
  badge: FreshnessBadge;
}

interface Props {
  open: boolean;
  onClose: () => void;
  data: CityHallData;
  onForceRefresh: () => void;
  refreshing: boolean;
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

export default function CityHall({ open, onClose, data, onForceRefresh, refreshing }: Props) {
  if (!open) return null;
  const totalEst =
    (data.saeyonSpendUsd ?? 0) + (data.cfCostUsd ?? 0) + (data.awsCostUsd ?? 0);

  return (
    <div
      className="absolute top-14 left-3 right-3 sm:left-4 sm:right-auto sm:w-72 z-30 bg-[#090d16]/92 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl pointer-events-auto max-h-[calc(100vh-13rem)] overflow-y-auto"
      role="dialog"
      aria-label="City Hall scorecard"
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 sticky top-0 bg-[#090d16]/95 backdrop-blur-md">
        <span className="text-slate-100 text-sm font-semibold tracking-tight flex-1">🏛 City Hall</span>
        <BadgeChip badge={data.badge} />
        <button
          onClick={onForceRefresh}
          disabled={refreshing}
          aria-label="Force refresh data"
          title="Force Refresh"
          className="ml-1 text-slate-400 hover:text-white disabled:opacity-40 text-xs font-mono border border-slate-700 rounded px-2 py-0.5 transition-colors"
        >
          {refreshing ? '…' : '↻'}
        </button>
        <button
          onClick={onClose}
          aria-label="Close City Hall"
          className="ml-1 text-slate-400 hover:text-white text-sm px-1"
        >
          ✕
        </button>
      </div>

      {/* Sections */}
      <div className="px-4 py-3 space-y-3.5">
        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1">OpenRouter Catalog</div>
          <Row label="Active skyscrapers" value={String(data.modelsTotal)} accent />
          <Row label="Estimated monthly burn" value={fmt(totalEst)} accent />
        </section>

        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1">Saeyon Fleet</div>
          <Row label="Monthly AI spend" value={fmt(data.saeyonSpendUsd)} />
        </section>

        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1">CF Harbor</div>
          <Row label="Zones" value={String(data.cfResources.zones)} />
          <Row label="Workers" value={String(data.cfResources.workers)} />
          <Row label="Pages" value={String(data.cfResources.pages)} />
          <Row label="D1 databases" value={String(data.cfResources.d1)} />
          <Row label="R2 buckets" value={String(data.cfResources.r2)} />
          <Row label="Est. monthly cost" value={fmt(data.cfCostUsd)} accent />
        </section>

        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1">AWS Industrial</div>
          <Row label="ECS tasks" value={String(data.awsResources.ecsTasks)} />
          <Row label="RDS instances" value={String(data.awsResources.rdsInstances)} />
          <Row label="S3 buckets" value={String(data.awsResources.s3Buckets)} />
          <Row label="EC2 instances" value={String(data.awsResources.ec2Instances)} />
          <Row label="Est. monthly cost" value={fmt(data.awsCostUsd)} accent />
        </section>

        <section>
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest mb-1">Train Radar</div>
          <Row
            label="Active collisions"
            value={data.collisionCount === 0 ? '✓ Clear' : `⚠ ${data.collisionCount}`}
            accent={data.collisionCount > 0}
          />
        </section>
      </div>
    </div>
  );
}
