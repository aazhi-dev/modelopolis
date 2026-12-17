/**
 * Building / Infra Inspector — appears on click pick, shows specs/pricing/cheaper swaps.
 */
import type { PickResult } from './raycaster';
import type { OpenRouterCatalogModel } from '../engine/openrouter';

interface Props {
  pick: PickResult | null;
  onClose: () => void;
  models?: OpenRouterCatalogModel[];
}

function kv(label: string, value: string | null | undefined) {
  if (!value && value !== '0') return null;
  return (
    <div key={label} className="flex justify-between items-start gap-2 py-1 border-b border-neutral-800 last:border-0">
      <span className="text-neutral-500 text-xs shrink-0">{label}</span>
      <span className="text-neutral-200 text-xs font-mono tabular-nums text-right min-w-0 break-words">{value}</span>
    </div>
  );
}

function BuildingPanel({ pick, models }: { pick: PickResult & { kind: 'building' }; models?: OpenRouterCatalogModel[] }) {
  const m: OpenRouterCatalogModel | undefined =
    models?.find((x) => x.id === (pick.modelId ?? pick.id));
  return (
    <>
      <div className="text-neutral-100 font-semibold text-sm mb-0.5 min-w-0 break-words">{m?.name ?? pick.label ?? pick.id}</div>
      {m?.provider && <div className="text-neutral-500 text-xs mb-2">{m.provider}</div>}
      <div className="space-y-0">
        {kv('Model ID', m?.id ?? pick.id)}
        {kv('Context', m?.contextLength ? `${(m.contextLength / 1000).toFixed(0)}k tokens` : null)}
        {kv('Prompt', m?.promptPricePerM != null ? `$${m.promptPricePerM.toFixed(2)}/1M` : null)}
        {kv('Completion', m?.completionPricePerM != null ? `$${m.completionPricePerM.toFixed(2)}/1M` : null)}
        {kv('Created', m?.created ? new Date(m.created * 1000).toLocaleDateString('en-US') : null)}
        {m?.isFree != null && kv('Free', m.isFree ? 'Yes' : 'No')}
        {m?.deprecated != null && m.deprecated && kv('Status', '⛔ Deprecated')}
      </div>
      {m && (
        <div className="mt-2 flex gap-1 flex-wrap">
          {m.supportsTools && <span className="text-[10px] border border-cyan-800 text-cyan-400 rounded px-1 py-0.5">🛁 tools</span>}
          {m.supportsVision && <span className="text-[10px] border border-indigo-800 text-indigo-400 rounded px-1 py-0.5">🔦 vision</span>}
          {m.supportsReasoning && <span className="text-[10px] border border-purple-800 text-purple-400 rounded px-1 py-0.5">👑 reasoning</span>}
        </div>
      )}
    </>
  );
}

function CFPanel({ pick }: { pick: PickResult & { kind: 'cf' } }) {
  return (
    <>
      <div className="text-neutral-100 font-semibold text-sm mb-2">CF: {pick.label ?? pick.id}</div>
      {kv('Resource ID', pick.id)}
    </>
  );
}

function AWSPanel({ pick }: { pick: PickResult & { kind: 'aws' } }) {
  return (
    <>
      <div className="text-neutral-100 font-semibold text-sm mb-2">AWS: {pick.label ?? pick.id}</div>
      {kv('Resource ID', pick.id)}
    </>
  );
}

export default function Inspector({ pick, onClose, models }: Props) {
  if (!pick || pick.kind === 'none') return null;
  return (
    <div
      className="absolute top-12 right-4 z-30 w-72 bg-[#0B0B0B] border border-[#242424] rounded-lg shadow-2xl pointer-events-auto"
      role="complementary"
      aria-label="Inspector"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#242424]">
        <span className="text-cyan-400 text-[10px] uppercase tracking-widest font-mono flex-1">
          {pick.kind === 'building' ? 'Model' : pick.kind === 'cf' ? 'CF Harbor' : 'AWS'}
        </span>
        <button
          onClick={onClose}
          aria-label="Close Inspector"
          className="text-neutral-500 hover:text-neutral-200 text-sm"
        >
          ✕
        </button>
      </div>
      <div className="px-4 py-3">
        {pick.kind === 'building' && (
          <BuildingPanel pick={pick as PickResult & { kind: 'building' }} models={models} />
        )}
        {pick.kind === 'cf' && <CFPanel pick={pick as PickResult & { kind: 'cf' }} />}
        {pick.kind === 'aws' && <AWSPanel pick={pick as PickResult & { kind: 'aws' }} />}
      </div>
    </div>
  );
}
