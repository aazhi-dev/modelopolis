/**
 * Read-only System Node, Provider Guild Talent Roster, and Work Shuttle Inspector.
 */
import { useState, useMemo } from 'react';
import type { PickResult } from './raycaster';
import type { OpenRouterCatalogModel } from '../engine/openrouter';
import type { TrainSchedule } from '../engine/trainScheduler';
import type { SystemWorldLayout, ProviderGuildDef, SystemNodeDef, HealthStatus } from '../engine/systemMap';
import type { ActiveWorkJob } from '../engine/workEngine';

interface Props {
  pick: PickResult | null;
  onClose: () => void;
  world: SystemWorldLayout;
  models: OpenRouterCatalogModel[];
  schedules: TrainSchedule[];
  activeJobs?: ActiveWorkJob[];
  onInspectGuild?: (guildId: string) => void;
}

const STATUS_BADGE: Record<HealthStatus, { label: string; cls: string }> = {
  healthy: { label: 'Healthy', cls: 'text-emerald-300 border-emerald-700/80 bg-emerald-950/50' },
  warning: { label: 'Warning', cls: 'text-amber-300 border-amber-700/80 bg-amber-950/50' },
  alert: { label: 'Alert', cls: 'text-rose-300 border-rose-700/80 bg-rose-950/50' },
  idle: { label: 'Idle', cls: 'text-slate-300 border-slate-700 bg-slate-900/70' },
};

function fmtCost(perM: number, isFree: boolean): string {
  if (isFree || perM === 0) return 'FREE';
  if (perM < 0.01) return `$${perM.toFixed(4)}/1M`;
  return `$${perM.toFixed(2)}/1M`;
}

function findCatalogModel(
  models: OpenRouterCatalogModel[],
  modelId: string,
): OpenRouterCatalogModel | undefined {
  const exact = models.find((m) => m.id === modelId);
  if (exact) return exact;
  const prefix = models.find((m) => m.id.startsWith(modelId));
  if (prefix) return prefix;
  const [vendor, slug = ''] = modelId.split('/');
  const token = slug.split(':free')[0].replace(/-\d+(\.\d+)?$/, '');
  return models.find(
    (m) => m.id.startsWith(`${vendor}/`) && m.id.toLowerCase().includes(token.toLowerCase()),
  );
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

function SystemNodePanel({
  node,
  models,
  onInspectGuild,
}: {
  node: SystemNodeDef;
  models: OpenRouterCatalogModel[];
  onInspectGuild?: (guildId: string) => void;
}) {
  const st = STATUS_BADGE[node.status];
  const assign = node.hiredAssignment;
  const primaryModel = assign ? findCatalogModel(models, assign.primaryModelId) : undefined;

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <span className={`text-[10px] font-mono border rounded px-1.5 py-0.5 ${st.cls}`}>{st.label}</span>
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">{node.zone}</span>
        </div>
        <div className="text-slate-100 font-semibold text-sm leading-snug">{node.label}</div>
        <div className="text-slate-400 text-xs mt-0.5">{node.subtitle}</div>
      </div>

      <div className="bg-slate-900/60 border border-slate-800 rounded-lg px-3 py-1">
        {node.metrics.map((m) => kv(m.label, m.value))}
      </div>

      {assign && (
        <div className="space-y-2">
          <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest">Hired Model Stack</div>
          <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/20 p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono text-emerald-300 uppercase">Primary</span>
              {primaryModel && (
                <span className="text-[10px] font-mono text-slate-300">
                  {fmtCost(primaryModel.promptPricePerM, primaryModel.isFree)} in · {fmtCost(primaryModel.completionPricePerM, primaryModel.isFree)} out
                </span>
              )}
            </div>
            <div className="text-xs font-mono text-slate-100 break-words">{assign.primaryModelId}</div>
          </div>

          {assign.fallbackModelIds.length > 0 && (
            <div className="space-y-1">
              {assign.fallbackModelIds.map((fid, idx) => {
                const fm = findCatalogModel(models, fid);
                return (
                  <div key={fid} className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/50 px-2.5 py-1.5">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono text-amber-300 mr-1.5">FB{idx + 1}</span>
                      <span className="text-[11px] font-mono text-slate-200 break-all">{fid}</span>
                    </div>
                    {fm && (
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {fmtCost(fm.promptPricePerM, fm.isFree)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {onInspectGuild && (
            <button
              onClick={() => {
                const prefix = assign.primaryModelId.split('/')[0];
                onInspectGuild(`guild-${prefix === 'meta-llama' ? 'meta' : prefix}`);
              }}
              className="w-full py-1.5 rounded-lg text-xs font-mono border border-cyan-800/80 bg-cyan-950/40 text-cyan-200 hover:bg-cyan-900/40 transition-colors"
            >
              Browse Provider Talent Guild →
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function GuildTalentPanel({ guild }: { guild: ProviderGuildDef }) {
  const [query, setQuery] = useState('');
  const [cap, setCap] = useState<'all' | 'free' | 'tools' | 'vision' | 'reasoning'>('all');

  const hiredSet = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const h of guild.hiredRoles) {
      const list = map.get(h.modelId) ?? [];
      list.push(h.role);
      map.set(h.modelId, list);
    }
    return map;
  }, [guild.hiredRoles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guild.models.filter((m) => {
      if (cap === 'free' && !m.isFree) return false;
      if (cap === 'tools' && !m.supportsTools) return false;
      if (cap === 'vision' && !m.supportsVision) return false;
      if (cap === 'reasoning' && !m.supportsReasoning) return false;
      if (!q) return true;
      return m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q);
    });
  }, [guild.models, query, cap]);

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: guild.accentHex }} />
          <span className="text-slate-100 font-semibold text-sm">{guild.name} Guild</span>
          <span className="ml-auto text-xs font-mono text-slate-400">{guild.models.length} talents</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 mt-2">
          <div className="rounded bg-slate-900/70 border border-slate-800 px-2 py-1.5">
            <div className="text-[10px] text-slate-500 font-mono">Hired</div>
            <div className="text-xs font-mono text-emerald-300 font-semibold">{guild.hiredRoles.length} roles</div>
          </div>
          <div className="rounded bg-slate-900/70 border border-slate-800 px-2 py-1.5">
            <div className="text-[10px] text-slate-500 font-mono">From</div>
            <div className="text-xs font-mono text-cyan-300 font-semibold">
              {guild.freeCount > 0 ? 'FREE' : `$${guild.minPromptPerM.toFixed(2)}/1M`}
            </div>
          </div>
          <div className="rounded bg-slate-900/70 border border-slate-800 px-2 py-1.5">
            <div className="text-[10px] text-slate-500 font-mono">Max Ctx</div>
            <div className="text-xs font-mono text-slate-200 font-semibold">
              {guild.maxContextLength ? `${Math.round(guild.maxContextLength / 1000)}k` : '—'}
            </div>
          </div>
        </div>
      </div>

      {guild.hiredRoles.length > 0 && (
        <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/20 p-2.5 space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-300">Active Saeyon Leases</div>
          {guild.hiredRoles.map((h, i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-200 truncate">{h.role}</span>
              <span className="text-emerald-300 font-mono truncate max-w-[140px]">{h.modelId.split('/')[1] ?? h.modelId}</span>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-1.5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${guild.models.length} hirable models…`}
          aria-label="Filter guild models"
          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
        />
        <div className="flex gap-1 flex-wrap">
          {(['all', 'free', 'tools', 'vision', 'reasoning'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setCap(f)}
              className={[
                'px-2 py-0.5 rounded text-[10px] font-mono border capitalize transition-colors',
                cap === f
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200',
              ].join(' ')}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
        {filtered.length === 0 ? (
          <div className="text-center py-4 text-xs text-slate-500 font-mono">No models match filter</div>
        ) : (
          filtered.map((m) => {
            const roles = hiredSet.get(m.id);
            return (
              <div
                key={m.id}
                className={[
                  'rounded-lg border px-2.5 py-2 space-y-1',
                  roles ? 'border-emerald-700/80 bg-emerald-950/20' : 'border-slate-800 bg-slate-900/50',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-100 truncate">{m.name}</div>
                    <div className="text-[10px] font-mono text-slate-500 truncate">{m.id}</div>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      m.isFree ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/70' : 'text-cyan-300'
                    }`}
                  >
                    {fmtCost(m.promptPricePerM, m.isFree)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                  <span>Out: {fmtCost(m.completionPricePerM, m.isFree)}</span>
                  <span>{Math.round(m.contextLength / 1000)}k ctx</span>
                </div>
                {(roles || m.supportsTools || m.supportsVision || m.supportsReasoning || m.deprecated) && (
                  <div className="flex gap-1 flex-wrap pt-0.5">
                    {roles?.map((r) => (
                      <span key={r} className="text-[9px] font-mono bg-emerald-500/20 border border-emerald-500/60 text-emerald-200 rounded px-1">
                        ★ {r}
                      </span>
                    ))}
                    {m.supportsTools && <span className="text-[9px] border border-cyan-800 text-cyan-300 rounded px-1">tools</span>}
                    {m.supportsVision && <span className="text-[9px] border border-indigo-800 text-indigo-300 rounded px-1">vision</span>}
                    {m.supportsReasoning && <span className="text-[9px] border border-purple-800 text-purple-300 rounded px-1">reasoning</span>}
                    {m.deprecated && <span className="text-[9px] border border-rose-800 text-rose-300 rounded px-1">deprecated</span>}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function WorkJobPanel({ job, models }: { job: ActiveWorkJob; models: OpenRouterCatalogModel[] }) {
  const m = findCatalogModel(models, job.hiredModelId);
  const stages = [
    'Planner dispatches from Ready Rack',
    `${job.roleLabel} executes on Track ${job.trackIndex + 1}`,
    `Calling ${job.hiredModelId.split('/')[1] ?? job.hiredModelId}`,
    'PRReviewer Gate -> Done Vault',
  ];

  return (
    <div className="space-y-3">
      <div>
        <div className="text-slate-100 font-semibold text-sm">{job.title}</div>
        <div className="text-slate-400 text-xs mt-0.5">
          Track {job.trackIndex + 1} · Role: {job.roleLabel}
        </div>
      </div>

      <div className="bg-slate-900/60 border border-slate-800 rounded-lg px-3 py-1">
        {kv('Origin', job.originLabel)}
        {kv('Parallel Track', `Track ${job.trackIndex + 1}`)}
        {kv('Role Tier', job.roleLabel)}
        {kv('Hired Model', job.hiredModelId)}
        {m && kv('Rate', `${fmtCost(m.promptPricePerM, m.isFree)} in / ${fmtCost(m.completionPricePerM, m.isFree)} out`)}
      </div>

      <div className="space-y-1.5">
        <div className="text-slate-500 text-[10px] font-mono uppercase tracking-widest">Execution Stages</div>
        {stages.map((label, idx) => {
          const done = idx < job.currentStageIndex;
          const active = idx === job.currentStageIndex;
          return (
            <div
              key={label}
              className={[
                'rounded border px-2.5 py-1.5 text-xs font-mono',
                active
                  ? 'border-cyan-500 bg-cyan-950/35 text-cyan-200'
                  : done
                    ? 'border-emerald-800/60 bg-emerald-950/20 text-emerald-300'
                    : 'border-slate-800 bg-slate-900/40 text-slate-500',
              ].join(' ')}
            >
              {done ? '✓ ' : active ? '▶ ' : '○ '}
              {label}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Inspector({ pick, onClose, world, models, activeJobs, onInspectGuild }: Props) {
  if (!pick || pick.kind === 'none') return null;

  const node = pick.kind === 'system-node' ? world.nodes.find((n) => n.id === pick.id) : undefined;
  const guild = pick.kind === 'guild' ? world.guilds.find((g) => g.id === pick.id) : undefined;
  const workJob =
    pick.kind === 'work-job'
      ? activeJobs?.find((j) => j.id === pick.id || `track-${j.trackIndex}` === pick.id)
      : undefined;

  const headerTitle =
    pick.kind === 'guild'
      ? 'Inside Provider Guild'
      : pick.kind === 'work-job'
        ? 'Active Work Dispatch'
        : node?.zone === 'citadel'
          ? 'Saeyon Component'
          : node?.zone === 'repos'
            ? 'GitHub Auto-Improve'
            : node?.zone === 'infra'
              ? 'Cloud Utility'
              : 'Integration Port';

  return (
    <div
      className="absolute top-14 left-3 right-3 sm:left-auto sm:right-4 sm:w-80 md:w-96 z-30 bg-[#090d16]/94 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl pointer-events-auto max-h-[calc(100vh-13rem)] overflow-y-auto"
      role="complementary"
      aria-label="Inspector"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 sticky top-0 bg-[#090d16]/95 backdrop-blur-md z-10">
        <span className="text-cyan-300 text-[10px] uppercase tracking-widest font-mono flex-1">
          {headerTitle}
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
        {node && <SystemNodePanel node={node} models={models} onInspectGuild={onInspectGuild} />}
        {guild && <GuildTalentPanel guild={guild} />}
        {workJob && <WorkJobPanel job={workJob} models={models} />}
        {pick.kind === 'work-job' && !workJob && (
          <div className="text-xs text-slate-300">{pick.label} — dispatch finished.</div>
        )}
      </div>
    </div>
  );
}
