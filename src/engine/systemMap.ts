/**
 * System-First Master Plan ("Modelopolis V2"):
 * Center = Saeyon Citadel (Command, Planner, Role Bays, Kaavalan Watchdog, PRReviewer, Memory)
 * West   = Connected Integrations (Gmail x2, Calendar, Docs, News/Reddit, Career) + Auto-Improve Repo Drydocks
 * South  = AWS Industrial Power Plant & Cloudflare Edge Harbor
 * East   = OpenRouter Talent Exchange (1 landmark Guild Tower per Provider; click to inspect hirable models)
 */
import type { OpenRouterCatalogModel } from './openrouter';
import type { TrainSchedule } from './trainScheduler';

export type ZoneId = 'citadel' | 'integrations' | 'repos' | 'infra' | 'guilds';
export type HealthStatus = 'healthy' | 'warning' | 'alert' | 'idle';

export interface HiredModelAssignment {
  role: string;
  tier: 'planner' | 'routine' | 'standard' | 'complex' | 'specialty';
  primaryModelId: string;
  fallbackModelIds: string[];
}

export interface SystemNodeDef {
  id: string;
  kind:
    | 'command-spire'
    | 'planner-dome'
    | 'worker-bay'
    | 'kaavalan-tower'
    | 'reviewer-gate'
    | 'memory-vault'
    | 'integration-mail'
    | 'integration-cal'
    | 'integration-docs'
    | 'integration-news'
    | 'integration-career'
    | 'repo-dock'
    | 'aws-facility'
    | 'cf-facility';
  zone: ZoneId;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  status: HealthStatus;
  metrics: Array<{ label: string; value: string }>;
  hiredAssignment?: HiredModelAssignment;
}

export interface ProviderGuildDef {
  id: string;
  providerKey: string;
  name: string;
  accentHex: string;
  x: number;
  z: number;
  models: OpenRouterCatalogModel[];
  freeCount: number;
  minPromptPerM: number;
  maxContextLength: number;
  hiredRoles: Array<{ role: string; modelId: string; isFallback: boolean }>;
}

export interface HiringCableDef {
  id: string;
  fromNodeId: string;
  toGuildId: string;
  fromPos: [number, number, number];
  toPos: [number, number, number];
  role: string;
  modelId: string;
  isFallback: boolean;
  accentHex: string;
}

export interface TransitRouteDef {
  id: string;
  scheduleId: string;
  name: string;
  cadence: string;
  colorHex: string;
  waypoints: [number, number, number][];
  phaseOffset: number;
  stationNodeId: string;
  targetModelId: string;
  guildId: string;
}

export interface RepoSummary {
  name: string;
  owner: string;
  autoImprove: boolean;
  openIssues: number;
  openPrs: number;
  status: HealthStatus;
}

export interface SystemWorldLayout {
  nodes: SystemNodeDef[];
  guilds: ProviderGuildDef[];
  hiringCables: HiringCableDef[];
  routes: TransitRouteDef[];
  overallHealth: HealthStatus;
}

const GUILD_SPECS: Array<{
  id: string;
  prefixes: string[];
  name: string;
  accentHex: string;
}> = [
  { id: 'anthropic', prefixes: ['anthropic'], name: 'Anthropic', accentHex: '#f59e0b' },
  { id: 'openai', prefixes: ['openai'], name: 'OpenAI', accentHex: '#10b981' },
  { id: 'google', prefixes: ['google'], name: 'Google DeepMind', accentHex: '#38bdf8' },
  { id: 'deepseek', prefixes: ['deepseek'], name: 'DeepSeek', accentHex: '#22d3ee' },
  { id: 'qwen', prefixes: ['qwen'], name: 'Qwen', accentHex: '#818cf8' },
  { id: 'meta', prefixes: ['meta-llama', 'meta'], name: 'Meta Llama', accentHex: '#60a5fa' },
  { id: 'mistralai', prefixes: ['mistralai', 'mistral'], name: 'Mistral', accentHex: '#fb923c' },
  { id: 'free-eco', prefixes: [], name: 'Free Eco Pool', accentHex: '#10f98c' },
  { id: 'other', prefixes: [], name: 'Frontier & Niche', accentHex: '#c084fc' },
];

export const DEFAULT_ASSIGNMENTS: HiredModelAssignment[] = [
  {
    role: 'Command Chat & Docs',
    tier: 'specialty',
    primaryModelId: 'deepseek/deepseek-chat',
    fallbackModelIds: ['google/gemini-2.5-flash', 'qwen/qwen-2.5-72b-instruct'],
  },
  {
    role: 'Planner HQ',
    tier: 'planner',
    primaryModelId: 'anthropic/claude-sonnet-4',
    fallbackModelIds: ['openai/gpt-4o', 'google/gemini-2.5-pro'],
  },
  {
    role: 'Routine Worker Bay',
    tier: 'routine',
    primaryModelId: 'deepseek/deepseek-chat',
    fallbackModelIds: ['qwen/qwen-2.5-72b-instruct', 'meta-llama/llama-3.3-70b-instruct'],
  },
  {
    role: 'Standard Worker Bay',
    tier: 'standard',
    primaryModelId: 'anthropic/claude-sonnet-4',
    fallbackModelIds: ['openai/gpt-4o', 'google/gemini-2.5-pro'],
  },
  {
    role: 'Complex Worker Bay',
    tier: 'complex',
    primaryModelId: 'anthropic/claude-opus-4',
    fallbackModelIds: ['openai/gpt-5', 'google/gemini-2.5-pro'],
  },
];

export const DEFAULT_REPOS: RepoSummary[] = [
  { name: 'saeyon-seyalan', owner: 'NichuSPN', autoImprove: true, openIssues: 3, openPrs: 1, status: 'healthy' },
  { name: 'modelopolis', owner: 'aazhi-dev', autoImprove: true, openIssues: 2, openPrs: 0, status: 'healthy' },
  { name: 'data-arena-core', owner: 'Data-ARENA-Space', autoImprove: false, openIssues: 4, openPrs: 1, status: 'idle' },
  { name: 'raja-agencies-ops', owner: 'raja-agencies', autoImprove: false, openIssues: 1, openPrs: 0, status: 'idle' },
];

export const DEFAULT_SYSTEM_SCHEDULES: TrainSchedule[] = [
  { id: 'sched-gmail', name: 'Mail Triage (2 Boxes)', station: 'Mail Port', skyscraper: 'deepseek/deepseek-chat', provider: 'deepseek', cadence: 'Daily 08:30' },
  { id: 'sched-morning', name: 'Morning Brief', station: 'Calendar Clock', skyscraper: 'anthropic/claude-sonnet-4', provider: 'anthropic', cadence: 'Daily 08:40' },
  { id: 'sched-news', name: 'News & Reddit Digest', station: 'Media Dish', skyscraper: 'google/gemini-2.0-flash-001', provider: 'google', cadence: 'Daily 07:00' },
  { id: 'sched-orwatch', name: 'OpenRouter Watch (S3)', station: 'Media Dish', skyscraper: 'deepseek/deepseek-chat', provider: 'deepseek', cadence: 'Daily 09:00' },
  { id: 'sched-kaavalan', name: 'Kaavalan 3h Watchdog', station: 'Kaavalan Tower', skyscraper: 'anthropic/claude-sonnet-4', provider: 'anthropic', cadence: '0 */3 * * *' },
  { id: 'sched-autoimprove', name: 'Auto-Improve Audit', station: 'GitHub Shipyards', skyscraper: 'anthropic/claude-opus-4', provider: 'anthropic', cadence: 'Mondays 10:00' },
  { id: 'sched-career', name: 'LinkedIn Career Coach', station: 'Career Hall', skyscraper: 'openai/gpt-4o-mini', provider: 'openai', cadence: 'Wednesdays 10:05' },
];

export function resolveGuildId(modelId: string, isFree = false): string {
  if (isFree) return 'free-eco';
  const prefix = (modelId.split('/')[0] ?? '').toLowerCase();
  for (const spec of GUILD_SPECS) {
    if (spec.prefixes.some((p) => prefix === p || prefix.startsWith(p))) {
      return spec.id;
    }
  }
  return 'other';
}

export function groupModelsIntoGuilds(
  models: OpenRouterCatalogModel[],
  assignments: HiredModelAssignment[] = DEFAULT_ASSIGNMENTS,
): ProviderGuildDef[] {
  const bucket = new Map<string, OpenRouterCatalogModel[]>();
  for (const spec of GUILD_SPECS) bucket.set(spec.id, []);

  for (const m of models) {
    const gid = resolveGuildId(m.id, m.isFree);
    bucket.get(gid)!.push(m);
  }

  // Arc placement on East Waterfront [x=190..310, z=-180..180]
  const total = GUILD_SPECS.length;
  return GUILD_SPECS.map((spec, idx) => {
    const t = total > 1 ? idx / (total - 1) : 0.5;
    const angle = (t - 0.5) * Math.PI * 0.72; // gentle arc facing West toward Saeyon Citadel
    const radius = 250;
    const centerX = 45;
    const x = Math.round(centerX + Math.cos(angle) * radius);
    const z = Math.round(Math.sin(angle) * radius * 0.95);

    const list = [...(bucket.get(spec.id) ?? [])].sort((a, b) => {
      if (a.promptPricePerM !== b.promptPricePerM) return a.promptPricePerM - b.promptPricePerM;
      return b.contextLength - a.contextLength;
    });

    const paidPrices = list.filter((m) => !m.isFree).map((m) => m.promptPricePerM);
    const minPromptPerM = paidPrices.length ? Math.min(...paidPrices) : 0;
    const maxContextLength = list.length ? Math.max(...list.map((m) => m.contextLength)) : 0;

    // Cross-reference which Saeyon roles hire models from this guild
    const hiredRoles: ProviderGuildDef['hiredRoles'] = [];
    for (const assign of assignments) {
      const pMatch =
        assign.primaryModelId.startsWith(`${spec.id}/`) ||
        (spec.prefixes.length > 0 && spec.prefixes.some((p) => assign.primaryModelId.startsWith(`${p}/`))) ||
        (spec.id === 'free-eco' && assign.primaryModelId.endsWith(':free'));
      if (pMatch) {
        hiredRoles.push({ role: assign.role, modelId: assign.primaryModelId, isFallback: false });
      }
      for (let fi = 0; fi < assign.fallbackModelIds.length; fi++) {
        const fid = assign.fallbackModelIds[fi];
        const fMatch =
          fid.startsWith(`${spec.id}/`) ||
          (spec.prefixes.length > 0 && spec.prefixes.some((p) => fid.startsWith(`${p}/`))) ||
          (spec.id === 'free-eco' && fid.endsWith(':free'));
        if (fMatch) {
          hiredRoles.push({ role: `${assign.role} (FB${fi + 1})`, modelId: fid, isFallback: true });
        }
      }
    }

    return {
      id: `guild-${spec.id}`,
      providerKey: spec.id,
      name: spec.name,
      accentHex: spec.accentHex,
      x,
      z,
      models: list,
      freeCount: list.filter((m) => m.isFree).length,
      minPromptPerM,
      maxContextLength,
      hiredRoles,
    };
  });
}

export interface BuildSystemWorldOptions {
  models: OpenRouterCatalogModel[];
  schedules?: TrainSchedule[];
  assignments?: HiredModelAssignment[];
  repos?: RepoSummary[];
  kaavalanStatus?: HealthStatus;
  kaavalanDetail?: string;
  saeyonSpendUsd?: number | null;
  cfCostUsd?: number | null;
  awsCostUsd?: number | null;
  conflictCount?: number;
}

export function buildSystemWorld(opts: BuildSystemWorldOptions): SystemWorldLayout {
  const assignments = opts.assignments ?? DEFAULT_ASSIGNMENTS;
  const schedules = opts.schedules?.length ? opts.schedules : DEFAULT_SYSTEM_SCHEDULES;
  const repos = opts.repos ?? DEFAULT_REPOS;
  const guilds = groupModelsIntoGuilds(opts.models, assignments);
  const byGuildKey = new Map(guilds.map((g) => [g.providerKey, g]));

  const findAssign = (tier: HiredModelAssignment['tier']) =>
    assignments.find((a) => a.tier === tier);

  const kaavalanStatus: HealthStatus = opts.kaavalanStatus ?? 'healthy';
  const conflictCount = opts.conflictCount ?? 0;

  const nodes: SystemNodeDef[] = [
    // ── ZONE 1: SAEYON CITADEL (Hero Center) ──
    {
      id: 'command-spire',
      kind: 'command-spire',
      zone: 'citadel',
      label: 'Saeyon Command Spire',
      subtitle: 'Chat · 2-Way ntfy · Android APK',
      x: 0,
      z: 0,
      status: 'healthy',
      metrics: [
        { label: 'Delivery', value: 'ntfy Push + WebSocket' },
        { label: 'Monthly AI Burn', value: opts.saeyonSpendUsd != null ? `$${opts.saeyonSpendUsd.toFixed(2)}` : '$12.40' },
        { label: 'Primary Agent', value: findAssign('specialty')?.primaryModelId ?? 'deepseek/deepseek-chat' },
      ],
      hiredAssignment: findAssign('specialty'),
    },
    {
      id: 'planner-dome',
      kind: 'planner-dome',
      zone: 'citadel',
      label: 'Planner HQ',
      subtitle: 'Orchestrator & Fallback Router',
      x: -36,
      z: -34,
      status: 'healthy',
      metrics: [
        { label: 'Active Schedules', value: `${schedules.length} cron jobs` },
        { label: 'Overlaps', value: conflictCount === 0 ? 'Clear' : `${conflictCount} window(s)` },
      ],
      hiredAssignment: findAssign('planner'),
    },
    {
      id: 'bay-routine',
      kind: 'worker-bay',
      zone: 'citadel',
      label: 'Routine Worker Bay',
      subtitle: 'Mail Triage · Journal · Digests',
      x: -44,
      z: 36,
      status: 'healthy',
      metrics: [
        { label: 'Workload', value: 'High-frequency triage' },
        { label: 'Target Tier', value: '< $0.30/1M' },
      ],
      hiredAssignment: findAssign('routine'),
    },
    {
      id: 'bay-standard',
      kind: 'worker-bay',
      zone: 'citadel',
      label: 'Standard Worker Bay',
      subtitle: 'Feature Coding · Docs · Career',
      x: 0,
      z: 54,
      status: 'healthy',
      metrics: [
        { label: 'Workload', value: 'PRs & Docs updates' },
        { label: 'Isolation', value: 'Git worktree + PR' },
      ],
      hiredAssignment: findAssign('standard'),
    },
    {
      id: 'bay-complex',
      kind: 'worker-bay',
      zone: 'citadel',
      label: 'Complex Worker Bay',
      subtitle: 'Architecture · Multi-File Overhauls',
      x: 44,
      z: 36,
      status: 'healthy',
      metrics: [
        { label: 'Workload', value: 'Deep reasoning & Three.js' },
        { label: 'Safeguard', value: 'Circuit-breaker active' },
      ],
      hiredAssignment: findAssign('complex'),
    },
    {
      id: 'kaavalan-tower',
      kind: 'kaavalan-tower',
      zone: 'citadel',
      label: 'Kaavalan Watchdog',
      subtitle: '3h Stale-Job & Recovery Sentinel',
      x: 42,
      z: -34,
      status: kaavalanStatus,
      metrics: [
        { label: 'Cadence', value: 'Every 3 hours' },
        { label: 'State', value: opts.kaavalanDetail ?? 'All queues healthy' },
      ],
    },
    {
      id: 'reviewer-gate',
      kind: 'reviewer-gate',
      zone: 'citadel',
      label: 'PRReviewer Gate',
      subtitle: 'Acceptance Check & Auto-Merge',
      x: -88,
      z: 0,
      status: 'healthy',
      metrics: [
        { label: 'Gate', value: 'Checks diff & tests' },
        { label: 'Auto-Merge', value: 'Enabled for verified PRs' },
      ],
    },
    {
      id: 'memory-vault',
      kind: 'memory-vault',
      zone: 'citadel',
      label: 'Memory & Commitments Vault',
      subtitle: 'Long-Term Context + Reminders',
      x: 0,
      z: -62,
      status: 'healthy',
      metrics: [
        { label: 'Store', value: 'Postgres nizhal_ninaivon' },
        { label: 'Modules', value: 'Memory · Journal · Reminders' },
      ],
    },

    // ── ZONE 2: WEST INTEGRATIONS & REPO SHIPYARDS ──
    {
      id: 'int-mail',
      kind: 'integration-mail',
      zone: 'integrations',
      label: 'Mail Port (2 Mailboxes)',
      subtitle: 'Personal + Work Gmail OAuth',
      x: -172,
      z: -108,
      status: 'healthy',
      metrics: [
        { label: 'Accounts', value: '2 Gmail inboxes' },
        { label: 'Cadence', value: 'Daily 08:30 IST' },
      ],
    },
    {
      id: 'int-cal',
      kind: 'integration-cal',
      zone: 'integrations',
      label: 'Calendar Clocktower',
      subtitle: 'Google Calendar Sync',
      x: -172,
      z: -42,
      status: 'healthy',
      metrics: [
        { label: 'Timezone', value: 'Asia/Kolkata (IST)' },
        { label: 'Triggers', value: 'Commitments + Morning Brief' },
      ],
    },
    {
      id: 'int-docs',
      kind: 'integration-docs',
      zone: 'integrations',
      label: 'Docs & Career Hall',
      subtitle: 'Google Docs + LinkedIn Coach',
      x: -172,
      z: 42,
      status: 'healthy',
      metrics: [
        { label: 'Living Doc', value: 'project notes' },
        { label: 'Career', value: 'Jobs + Resume improvements' },
      ],
    },
    {
      id: 'int-news',
      kind: 'integration-news',
      zone: 'integrations',
      label: 'News & Model Watch Dish',
      subtitle: 'News · Reddit · OpenRouter Watch',
      x: -172,
      z: 108,
      status: 'healthy',
      metrics: [
        { label: 'Price State', value: 'S3 daily diff memory' },
        { label: 'Target', value: 'Free & <$1/M gems' },
      ],
    },
    ...repos.map((repo, idx): SystemNodeDef => ({
      id: `repo-${repo.name}`,
      kind: 'repo-dock',
      zone: 'repos',
      label: `${repo.owner}/${repo.name}`,
      subtitle: repo.autoImprove ? 'Auto-Improve (Mon/Wed/Fri)' : 'Manual / On-Demand Dock',
      x: -265,
      z: -90 + idx * 60,
      status: repo.autoImprove ? 'healthy' : 'idle',
      metrics: [
        { label: 'Open Issues', value: String(repo.openIssues) },
        { label: 'Open PRs', value: String(repo.openPrs) },
        { label: 'Cadence', value: repo.autoImprove ? 'Mon / Wed / Fri' : 'On demand' },
      ],
    })),

    // ── ZONE 3: SOUTH INFRASTRUCTURE UTILITIES ──
    {
      id: 'infra-cf',
      kind: 'cf-facility',
      zone: 'infra',
      label: 'Cloudflare Edge Harbor',
      subtitle: '4 Domains · Workers · Pages',
      x: -95,
      z: 168,
      status: 'healthy',
      metrics: [
        { label: 'Zones', value: 'aazhi.dev, datanadhi.com, +2' },
        { label: 'Est. Cost', value: opts.cfCostUsd != null ? `$${opts.cfCostUsd.toFixed(2)}/mo` : '$0.00/mo (Free tier)' },
      ],
    },
    {
      id: 'infra-aws',
      kind: 'aws-facility',
      zone: 'infra',
      label: 'AWS Power Plant (ap-south-1)',
      subtitle: 'ECS Fargate · RDS Postgres · S3',
      x: 95,
      z: 168,
      status: 'healthy',
      metrics: [
        { label: 'Compute', value: 'ECS saeyon-seyalan-workers' },
        { label: 'Storage', value: 'RDS Postgres + S3 State' },
        { label: 'Est. Cost', value: opts.awsCostUsd != null ? `$${opts.awsCostUsd.toFixed(2)}/mo` : '$99.48/mo' },
      ],
    },
  ];

  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  // ── HIRING CABLES: Connect Role Nodes -> Hired Provider Guilds ──
  const hiringCables: HiringCableDef[] = [];
  const roleNodeForTier: Record<HiredModelAssignment['tier'], string> = {
    specialty: 'command-spire',
    planner: 'planner-dome',
    routine: 'bay-routine',
    standard: 'bay-standard',
    complex: 'bay-complex',
  };

  for (const assign of assignments) {
    const sourceNode = nodeById.get(roleNodeForTier[assign.tier]);
    if (!sourceNode) continue;

    const addCable = (modelId: string, isFallback: boolean, idx: number) => {
      const gKey = resolveGuildId(modelId, modelId.endsWith(':free'));
      const guild = byGuildKey.get(gKey) ?? byGuildKey.get('other');
      if (!guild) return;
      hiringCables.push({
        id: `cable-${sourceNode.id}-${idx}-${gKey}`,
        fromNodeId: sourceNode.id,
        toGuildId: guild.id,
        fromPos: [sourceNode.x, isFallback ? 8 : 14, sourceNode.z],
        toPos: [guild.x, isFallback ? 12 : 22, guild.z],
        role: assign.role,
        modelId,
        isFallback,
        accentHex: isFallback ? '#64748b' : guild.accentHex,
      });
    };

    addCable(assign.primaryModelId, false, 0);
    assign.fallbackModelIds.forEach((fid, i) => addCable(fid, true, i + 1));
  }

  // ── ANIMATED TRANSIT ROUTES: Station -> Saeyon Hub -> Hired Guild -> Command Spire ──
  const ROUTE_COLORS = ['#38bdf8', '#f59e0b', '#10f98c', '#c084fc', '#fb7185', '#22d3ee', '#fbbf24'];
  const stationMapping: Array<[RegExp, string]> = [
    [/mail/i, 'int-mail'],
    [/cal|morning/i, 'int-cal'],
    [/news|reddit|watch|exchange/i, 'int-news'],
    [/career|linkedin/i, 'int-docs'],
    [/kaavalan/i, 'kaavalan-tower'],
    [/auto|improve|repo/i, 'reviewer-gate'],
  ];

  const routes: TransitRouteDef[] = schedules.map((s, i) => {
    let stationId = 'int-cal';
    for (const [re, targetId] of stationMapping) {
      if (re.test(s.name) || re.test(s.station)) {
        stationId = targetId;
        break;
      }
    }
    const startNode = nodeById.get(stationId) ?? nodeById.get('int-cal')!;
    const plannerNode = nodeById.get('planner-dome')!;
    const spireNode = nodeById.get('command-spire')!;
    const gKey = resolveGuildId(s.skyscraper || s.provider, (s.skyscraper || '').endsWith(':free'));
    const guild = byGuildKey.get(gKey) ?? byGuildKey.get('other')!;

    const y = 11 + (i % 3) * 2.2; // slightly layered rail heights avoid train clipping at intersections
    return {
      id: `route-${s.id}`,
      scheduleId: s.id,
      name: s.name,
      cadence: s.cadence,
      colorHex: ROUTE_COLORS[i % ROUTE_COLORS.length],
      stationNodeId: startNode.id,
      targetModelId: s.skyscraper,
      guildId: guild.id,
      phaseOffset: i / Math.max(1, schedules.length),
      waypoints: [
        [startNode.x, y, startNode.z],
        [plannerNode.x, y + 1.5, plannerNode.z],
        [guild.x, y + 3, guild.z],
        [spireNode.x, y + 1, spireNode.z],
        [startNode.x, y, startNode.z], // closed scenic loop
      ],
    };
  });

  const overallHealth: HealthStatus =
    kaavalanStatus === 'alert' ? 'alert' : kaavalanStatus === 'warning' || conflictCount > 4 ? 'warning' : 'healthy';

  return {
    nodes,
    guilds,
    hiringCables,
    routes,
    overallHealth,
  };
}
