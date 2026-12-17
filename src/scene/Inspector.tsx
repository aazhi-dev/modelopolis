/**
 * Building / Train / Infra Inspector — appears on click/tap pick in 3D canvas.
 */
import type { PickResult } from './raycaster';
import type { OpenRouterCatalogModel } from '../engine/openrouter';
import type { TrainSchedule } from '../engine/trainScheduler';

interface Props {
  pick: PickResult | null;
  onClose: () => void;
  models?: OpenRouterCatalogModel[];
  schedules?: TrainSchedule[];
}

function kv(label: string, value: string | null | undefined) {
  if (!value && value !== '0') return null;
  return (
    <div key={label} className="flex justify-between items-start gap-2 py-1.5 border-b border-slate-800/80 last:border-0">
      <span className="text-slate-400 text-xs shrink-0">{label}</span>
      <span className="text-slate-100 text-xs font-mono tabular-nums text-right min-w-0 break-words">{value}</span>
    </div>
  );
}

function BuildingPanel({ pick, models }: { pick: PickResult & { kind: 'building' }; models?: OpenRouterCatalogModel[] }) {
  const m: OpenRouterCatalogModel | undefined =
    pick.model ?? models?.find((x) => x.id === (pick.modelId ?? pick.id));
  return (
    <>
      <div className="text-slate-100 font-semibold text-sm mb-0.5 min-w-0 break-words">{m?.name ?? pick.label ?? pick.id}</div>
      {m?.provider && <div className="text-cyan-400 text-xs font-mono mb-2">{m.provider}</div>}
      <div className="space-y-0">
        {kv('Model ID', m?.id ?? pick.modelId ?? pick.id)}
        {kv('Context', m?.contextLength ? `${Math.round(m.contextLength / 1000)}k tokens` : null)}
        {kv('Prompt', m?.promptPricePerM != null ? `$${m.promptPricePerM.toFixed(2)}/1M` : null)}
        {kv('Completion', m?.completionPricePerM != null ? `$${m.completionPricePerM.toFixed(2)}/1M` : null)}
        {kv('Created', m?.created ? new Date(m.created * 1000).toLocaleDateString('en-US') : null)}
        {m?.isFree != null && kv('Tier', m.isFree ? 'Free Eco Park' : 'Paid')}
        {m?.deprecated && kv('Status', '⛔ Deprecated')}
      </div>
      {m && (
        <div className="mt-2.5 flex gap-1.5 flex-wrap">
          {m.supportsTools && <span className="text-[10px] border border-cyan-700/80 bg-cyan-950/50 text-cyan-300 rounded px-1.5 py-0.5">🛁 tools</span>}
          {m.supportsVision && <span className="text-[10px] border border-indigo-700/80 bg-indigo-950/50 text-indigo-300 rounded px-1.5 py-0.5">🔦 vision</span>}
          {m.supportsReasoning && <span className="text-[10px] border border-purple-700/80 bg-purple-950/50 text-purple-300 rounded px-1.5 py-0.5">👑 reasoning</span>}
        </div>
      )}
    </>
  );
}

function TrainPanel({ pick, schedules }: { pick: PickResult & { kind: 'train' }; schedules?: TrainSchedule[] }) {
  const idx = Number.parseInt(pick.id.replace('train-', ''), 10);
  const sched = Number.isFinite(idx) && schedules?.length ? schedules[idx % schedules.length] : undefined;
  return (
    <>
      <div className="text-slate-100 font-semibold text-sm mb-2">{pick.label || pick.id}</div>
      {kv('Train ID', pick.id)}
      {sched && (
        <>
          {kv('Schedule', sched.name)}
          {kv('Cadence', sched.cadence)}
          {kv('Origin hub', sched.station)}
          {kv('Target model', sched.skyscraper)}
        </>
      )}
    </>
  );
}

function CFPanel({ pick }: { pick: PickResult & { kind: 'cf' } }) {
  return (
    <>
      <div className="text-slate-100 font-semibold text-sm mb-2 capitalize">{pick.label ?? pick.id}</div>
      {kv('District', 'CF Harbor (D2)')}
      {kv('Facility ID', pick.id)}
      {kv('Region', 'Edge Global')}
    </>
  );
}

function AWSPanel({ pick }: { pick: PickResult & { kind: 'aws' } }) {
  return (
    <>
      <div className="text-slate-100 font-semibold text-sm mb-2 capitalize">{pick.label ?? pick.id}</div>
      {kv('District', 'AWS Industrial (D3)')}
      {kv('Facility ID', pick.id)}
      {kv('Region', 'ap-south-1')}
    </>
  );
}

export default function Inspector({ pick, onClose, models, schedules }: Props) {
  if (!pick || pick.kind === 'none') return null;
  const kindLabel =
    pick.kind === 'building'
      ? 'Skyscraper'
      : pick.kind === 'train'
        ? 'Agent Monorail'
        : pick.kind === 'cf'
          ? 'CF Harbor'
          : 'AWS District';

  return (
    <div
      className="absolute top-14 left-3 right-3 sm:left-auto sm:right-4 sm:w-80 z-30 bg-[#090d16]/92 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl pointer-events-auto max-h-[calc(100vh-13rem)] overflow-y-auto"
      role="complementary"
      aria-label="Inspector"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 sticky top-0 bg-[#090d16]/95 backdrop-blur-md">
        <span className="text-cyan-300 text-[10px] uppercase tracking-widest font-mono flex-1">
          {kindLabel}
        </span>
        <button
          onClick={onClose}
          aria-label="Close Inspector"
          className="text-slate-400 hover:text-white text-sm px-1"
        >
          ✕
        </button>
      </div>
      <div className="px-4 py-3">
        {pick.kind === 'building' && (
          <BuildingPanel pick={pick as PickResult & { kind: 'building' }} models={models} />
        )}
        {pick.kind === 'train' && (
          <TrainPanel pick={pick as PickResult & { kind: 'train' }} schedules={schedules} />
        )}
        {pick.kind === 'cf' && <CFPanel pick={pick as PickResult & { kind: 'cf' }} />}
        {pick.kind === 'aws' && <AWSPanel pick={pick as PickResult & { kind: 'aws' }} />}
      </div>
    </div>
  );
}
