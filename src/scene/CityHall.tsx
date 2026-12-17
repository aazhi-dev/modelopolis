/**
 * City Hall Scorecard — C key opens/closes.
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
      ? 'text-emerald-400 border-emerald-800'
      : badge.kind === 'cached'
        ? 'text-amber-400 border-amber-800'
        : 'text-neutral-400 border-neutral-700';
  return (
    <span className={`text-xs font-mono tabular-nums border rounded px-1.5 py-0.5 ${color}`}>
      {badge.label}
    </span>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex justify-between items-center py-1 border-b border-neutral-800 last:border-0">
      <span className="text-neutral-500 text-xs">{label}</span>
      <span className={`text-xs font-mono tabular-nums ${accent ? 'text-cyan-300' : 'text-neutral-200'}`}>{value}</span>
    </div>
  );
}

export default function CityHall({ open, onClose, data, onForceRefresh, refreshing }: Props) {
  if (!open) return null;
  return (
    <div
      className="absolute top-12 left-4 z-30 w-72 bg-[#0B0B0B] border border-[#242424] rounded-lg shadow-2xl pointer-events-auto"
      role="dialog"
      aria-label="City Hall scorecard"
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#242424]">
        <span className="text-neutral-100 text-sm font-semibold tracking-tight flex-1">🏛 City Hall</span>
        <BadgeChip badge={data.badge} />
        <button
          onClick={onForceRefresh}
          disabled={refreshing}
          aria-label="Force refresh data"
          title="Force Refresh"
          className="ml-1 text-neutral-500 hover:text-neutral-200 disabled:opacity-40 text-xs font-mono border border-neutral-700 rounded px-2 py-0.5 transition-colors"
        >
          {refreshing ? '…' : '↻'}
        </button>
        <button
          onClick={onClose}
          aria-label="Close City Hall"
          className="ml-1 text-neutral-500 hover:text-neutral-200 text-sm"
        >
          ✕
        </button>
      </div>

      {/* Sections */}
      <div className="px-4 py-3 space-y-4">
        {/* OpenRouter */}
        <section>
          <div className="text-neutral-600 text-[10px] uppercase tracking-widest mb-1">OpenRouter Models</div>
          <Row label="Total models" value={String(data.modelsTotal)} accent />
        </section>

        {/* Saeyon */}
        <section>
          <div className="text-neutral-600 text-[10px] uppercase tracking-widest mb-1">Saeyon Fleet</div>
          <Row label="Total spend" value={fmt(data.saeyonSpendUsd)} />
        </section>

        {/* Cloudflare */}
        <section>
          <div className="text-neutral-600 text-[10px] uppercase tracking-widest mb-1">CF Harbor</div>
          <Row label="Zones" value={String(data.cfResources.zones)} />
          <Row label="Workers" value={String(data.cfResources.workers)} />
          <Row label="Pages" value={String(data.cfResources.pages)} />
          <Row label="D1 databases" value={String(data.cfResources.d1)} />
          <Row label="R2 buckets" value={String(data.cfResources.r2)} />
          <Row label="Est. monthly cost" value={fmt(data.cfCostUsd)} accent />
        </section>

        {/* AWS */}
        <section>
          <div className="text-neutral-600 text-[10px] uppercase tracking-widest mb-1">AWS Industrial</div>
          <Row label="ECS tasks" value={String(data.awsResources.ecsTasks)} />
          <Row label="RDS instances" value={String(data.awsResources.rdsInstances)} />
          <Row label="S3 buckets" value={String(data.awsResources.s3Buckets)} />
          <Row label="EC2 instances" value={String(data.awsResources.ec2Instances)} />
          <Row label="Est. monthly cost" value={fmt(data.awsCostUsd)} accent />
        </section>

        {/* Collisions */}
        <section>
          <div className="text-neutral-600 text-[10px] uppercase tracking-widest mb-1">Train Radar</div>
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
