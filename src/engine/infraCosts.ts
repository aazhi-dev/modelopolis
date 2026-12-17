/** Cloudflare + AWS monthly cost estimators (USD, list prices, no live billing API). */

export interface CostLine {
  resource: string;
  service: string;
  monthlyUsd: number;
  detail: string;
}

export interface CostEstimate {
  provider: 'cloudflare' | 'aws';
  currency: 'USD';
  monthlyUsd: number;
  lines: CostLine[];
  freeTierHeadroom?: {
    workersRequestsUsedPct: number;
    pagesBuildsUsedPct: number;
    r2StorageUsedPct: number;
    d1StorageUsedPct: number;
  };
}

/** Cloudflare list pricing (USD). */
export const CF_PRICING = {
  workersPaidBaseUsd: 5,
  workersIncludedRequestsPerMonth: 10_000_000,
  workersOveragePerMillionUsd: 0.3,
  pagesFreeBuildsPerMonth: 500,
  pagesProUsd: 20,
  d1FreeStorageGb: 5,
  d1PaidOveragePerGbUsd: 0.75,
  r2FreeStorageGb: 10,
  r2StoragePerGbUsd: 0.015,
  r2FreeClassAOps: 1_000_000,
  r2FreeClassBOps: 10_000_000,
  r2ClassAPerMillionUsd: 4.5,
  r2ClassBPerMillionUsd: 0.36,
  zonePlanUsd: {
    free: 0,
    pro: 20,
    business: 200,
    enterprise: 0,
  } as Record<ZonePlan, number>,
} as const;

export type ZonePlan = 'free' | 'pro' | 'business' | 'enterprise';

export interface CfZone {
  name: string;
  plan: ZonePlan;
}

export interface CfWorker {
  name: string;
  dailyRequests: number;
  paid?: boolean;
}

export interface CfPagesProject {
  name: string;
  monthlyBuilds: number;
  plan?: 'free' | 'pro';
}

export interface CfD1Database {
  name: string;
  storageGb?: number;
}

export interface CfR2Bucket {
  name: string;
  storageGb?: number;
  classAOps?: number;
  classBOps?: number;
}

export interface CloudflareInputs {
  zones?: CfZone[];
  workers?: CfWorker[];
  pages?: CfPagesProject[];
  d1?: CfD1Database[];
  r2?: CfR2Bucket[];
}

export interface AwsEcsService {
  name: string;
  desiredCount: number;
  cpuUnits: number;
  memoryMb: number;
}

export interface AwsEcsCluster {
  name: string;
  services: AwsEcsService[];
}

export interface AwsRdsInstance {
  identifier: string;
  instanceClass: string;
  storageGb: number;
  multiAz?: boolean;
}

export interface AwsS3Bucket {
  name: string;
  storageGb: number;
  objects?: number;
}

export interface AwsEc2Instance {
  id: string;
  instanceType: string;
  state: 'running' | 'stopped';
  ebsGb?: number;
}

export interface AwsInputs {
  ecs?: AwsEcsCluster[];
  rds?: AwsRdsInstance[];
  s3?: AwsS3Bucket[];
  ec2?: AwsEc2Instance[];
  secrets?: string[];
}

export const AWS_PRICING = {
  hoursPerMonth: 730,
  fargateVcpuHourUsd: 0.04048,
  fargateGbHourUsd: 0.004445,
  s3StandardPerGbUsd: 0.023,
  ebsGp3PerGbUsd: 0.08,
  secretsPerSecretUsd: 0.4,
  rdsHourlyUsd: {
    'db.t4g.micro': 0.016,
    'db.t4g.small': 0.032,
    'db.t4g.medium': 0.065,
    'db.t3.micro': 0.018,
    'db.t3.small': 0.034,
    'db.t3.medium': 0.068,
    'db.r6g.large': 0.127,
    'db.r6g.xlarge': 0.254,
  } as Record<string, number>,
  rdsStoragePerGbUsd: 0.115,
  ec2HourlyUsd: {
    't3.nano': 0.0052,
    't3.micro': 0.0104,
    't3.small': 0.0208,
    't3.medium': 0.0416,
    't3.large': 0.0832,
    't4g.micro': 0.0084,
    't4g.small': 0.0168,
    't4g.medium': 0.0336,
    'm6i.large': 0.096,
    'm6i.xlarge': 0.192,
    'c6i.large': 0.085,
    'c6i.xlarge': 0.17,
  } as Record<string, number>,
} as const;

export function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

export function estimateWorkersCost(workers: CfWorker[]): CostLine {
  const monthlyRequests = workers.reduce((sum, w) => sum + Math.max(0, w.dailyRequests) * 30, 0);
  const anyPaid = workers.some((w) => w.paid === true);
  const overage = Math.max(0, monthlyRequests - CF_PRICING.workersIncludedRequestsPerMonth);
  const paid = anyPaid || overage > 0;
  const monthlyUsd = paid
    ? CF_PRICING.workersPaidBaseUsd +
      (overage / 1_000_000) * CF_PRICING.workersOveragePerMillionUsd
    : 0;
  return {
    resource: 'workers',
    service: 'Cloudflare Workers',
    monthlyUsd: roundUsd(monthlyUsd),
    detail: `${workers.length} worker(s), ~${Math.round(monthlyRequests).toLocaleString('en-US')} req/mo${
      paid ? ' (paid plan)' : ' (free tier)'
    }`,
  };
}

export function estimatePagesCost(projects: CfPagesProject[]): CostLine {
  let total = 0;
  let overBuilds = 0;
  for (const p of projects) {
    const over = Math.max(0, p.monthlyBuilds - CF_PRICING.pagesFreeBuildsPerMonth);
    if (over > 0 || p.plan === 'pro') {
      total += CF_PRICING.pagesProUsd;
      overBuilds += over;
    }
  }
  return {
    resource: 'pages',
    service: 'Cloudflare Pages',
    monthlyUsd: roundUsd(total),
    detail: `${projects.length} project(s), ${
      overBuilds > 0 ? `${overBuilds} build(s) over 500/mo free tier` : 'within 500 builds/project/mo free tier'
    }`,
  };
}

export function estimateD1Cost(databases: CfD1Database[]): CostLine {
  const storageGb = databases.reduce((sum, d) => sum + Math.max(0, d.storageGb ?? 0), 0);
  const overage = Math.max(0, storageGb - CF_PRICING.d1FreeStorageGb);
  return {
    resource: 'd1',
    service: 'Cloudflare D1',
    monthlyUsd: roundUsd(overage * CF_PRICING.d1PaidOveragePerGbUsd),
    detail: `${databases.length} database(s), ${storageGb.toFixed(2)} GB stored (5 GB free)`,
  };
}

export function estimateR2Cost(buckets: CfR2Bucket[]): CostLine {
  const storageGb = buckets.reduce((sum, b) => sum + Math.max(0, b.storageGb ?? 0), 0);
  const classA = buckets.reduce((sum, b) => sum + Math.max(0, b.classAOps ?? 0), 0);
  const classB = buckets.reduce((sum, b) => sum + Math.max(0, b.classBOps ?? 0), 0);
  const storageUsd = Math.max(0, storageGb - CF_PRICING.r2FreeStorageGb) * CF_PRICING.r2StoragePerGbUsd;
  const classAUsd =
    (Math.max(0, classA - CF_PRICING.r2FreeClassAOps) / 1_000_000) * CF_PRICING.r2ClassAPerMillionUsd;
  const classBUsd =
    (Math.max(0, classB - CF_PRICING.r2FreeClassBOps) / 1_000_000) * CF_PRICING.r2ClassBPerMillionUsd;
  return {
    resource: 'r2',
    service: 'Cloudflare R2',
    monthlyUsd: roundUsd(storageUsd + classAUsd + classBUsd),
    detail: `${buckets.length} bucket(s), ${storageGb.toFixed(2)} GB stored (10 GB free)`,
  };
}

export function estimateZonesCost(zones: CfZone[]): CostLine {
  const monthlyUsd = zones.reduce((sum, z) => sum + (CF_PRICING.zonePlanUsd[z.plan] ?? 0), 0);
  return {
    resource: 'zones',
    service: 'Cloudflare Zones',
    monthlyUsd: roundUsd(monthlyUsd),
    detail: `${zones.length} zone(s) on plan pricing`,
  };
}

export function estimateCloudflareCost(input: CloudflareInputs): CostEstimate {
  const zones = input.zones ?? [];
  const workers = input.workers ?? [];
  const pages = input.pages ?? [];
  const d1 = input.d1 ?? [];
  const r2 = input.r2 ?? [];
  const lines = [
    estimateZonesCost(zones),
    estimateWorkersCost(workers),
    estimatePagesCost(pages),
    estimateD1Cost(d1),
    estimateR2Cost(r2),
  ];

  const monthlyRequests = workers.reduce((s, w) => s + Math.max(0, w.dailyRequests) * 30, 0);
  const maxBuilds = pages.reduce((m, p) => Math.max(m, p.monthlyBuilds), 0);
  const r2Storage = r2.reduce((s, b) => s + Math.max(0, b.storageGb ?? 0), 0);
  const d1Storage = d1.reduce((s, d) => s + Math.max(0, d.storageGb ?? 0), 0);

  return {
    provider: 'cloudflare',
    currency: 'USD',
    monthlyUsd: roundUsd(lines.reduce((sum, l) => sum + l.monthlyUsd, 0)),
    lines,
    freeTierHeadroom: {
      workersRequestsUsedPct: pct(
        monthlyRequests,
        CF_PRICING.workersIncludedRequestsPerMonth,
      ),
      pagesBuildsUsedPct: pct(maxBuilds, CF_PRICING.pagesFreeBuildsPerMonth),
      r2StorageUsedPct: pct(r2Storage, CF_PRICING.r2FreeStorageGb),
      d1StorageUsedPct: pct(d1Storage, CF_PRICING.d1FreeStorageGb),
    },
  };
}

function pct(used: number, limit: number): number {
  if (limit <= 0) return 0;
  return Math.round(Math.min(999, (used / limit) * 100));
}

export function estimateEcsCost(clusters: AwsEcsCluster[]): CostLine {
  let vcpuHours = 0;
  let gbHours = 0;
  let taskCount = 0;
  let serviceCount = 0;
  for (const cluster of clusters) {
    for (const svc of cluster.services) {
      serviceCount += 1;
      const tasks = Math.max(0, svc.desiredCount);
      taskCount += tasks;
      // Fargate bills at least 0.25 vCPU and 0.5 GB per task.
      const vcpu = Math.max(0.25, svc.cpuUnits / 1024);
      const gb = Math.max(0.5, svc.memoryMb / 1024);
      vcpuHours += vcpu * tasks * AWS_PRICING.hoursPerMonth;
      gbHours += gb * tasks * AWS_PRICING.hoursPerMonth;
    }
  }
  const monthlyUsd =
    vcpuHours * AWS_PRICING.fargateVcpuHourUsd + gbHours * AWS_PRICING.fargateGbHourUsd;
  return {
    resource: 'ecs',
    service: 'AWS ECS Fargate',
    monthlyUsd: roundUsd(monthlyUsd),
    detail: `${clusters.length} cluster(s), ${serviceCount} service(s), ${taskCount} task(s) Fargate`,
  };
}

export function estimateRdsCost(instances: AwsRdsInstance[]): CostLine {
  let monthlyUsd = 0;
  for (const db of instances) {
    const hourly = AWS_PRICING.rdsHourlyUsd[db.instanceClass] ?? AWS_PRICING.rdsHourlyUsd['db.t4g.micro'];
    const instanceCost = hourly * AWS_PRICING.hoursPerMonth * (db.multiAz ? 2 : 1);
    const storageCost =
      Math.max(0, db.storageGb) * AWS_PRICING.rdsStoragePerGbUsd * (db.multiAz ? 2 : 1);
    monthlyUsd += instanceCost + storageCost;
  }
  return {
    resource: 'rds',
    service: 'AWS RDS Postgres',
    monthlyUsd: roundUsd(monthlyUsd),
    detail: `${instances.length} instance(s), ${instances.reduce((s, d) => s + Math.max(0, d.storageGb), 0)} GB gp2/gp3 storage`,
  };
}

export function estimateS3Cost(buckets: AwsS3Bucket[]): CostLine {
  const storageGb = buckets.reduce((s, b) => s + Math.max(0, b.storageGb), 0);
  const monthlyUsd = storageGb * AWS_PRICING.s3StandardPerGbUsd;
  return {
    resource: 's3',
    service: 'AWS S3',
    monthlyUsd: roundUsd(monthlyUsd),
    detail: `${buckets.length} bucket(s), ${storageGb.toFixed(2)} GB standard storage`,
  };
}

export function estimateEc2Cost(instances: AwsEc2Instance[]): CostLine {
  let monthlyUsd = 0;
  let running = 0;
  for (const inst of instances) {
    const hourly = AWS_PRICING.ec2HourlyUsd[inst.instanceType] ?? AWS_PRICING.ec2HourlyUsd['t3.micro'];
    if (inst.state === 'running') {
      running += 1;
      monthlyUsd += hourly * AWS_PRICING.hoursPerMonth;
    }
    // Stopped instances only pay for attached EBS volumes.
    monthlyUsd += Math.max(0, inst.ebsGb ?? 0) * AWS_PRICING.ebsGp3PerGbUsd;
  }
  return {
    resource: 'ec2',
    service: 'AWS EC2',
    monthlyUsd: roundUsd(monthlyUsd),
    detail: `${instances.length} instance(s), ${running} running, ${instances.length - running} stopped (EBS only)`,
  };
}

export function estimateSecretsCost(secrets: string[]): CostLine {
  const monthlyUsd = secrets.length * AWS_PRICING.secretsPerSecretUsd;
  return {
    resource: 'secrets',
    service: 'AWS Secrets Manager',
    monthlyUsd: roundUsd(monthlyUsd),
    detail: `${secrets.length} secret(s) at $0.40/secret/mo`,
  };
}

export function estimateAwsCost(input: AwsInputs): CostEstimate {
  const lines = [
    estimateEcsCost(input.ecs ?? []),
    estimateRdsCost(input.rds ?? []),
    estimateS3Cost(input.s3 ?? []),
    estimateEc2Cost(input.ec2 ?? []),
    estimateSecretsCost(input.secrets ?? []),
  ];
  return {
    provider: 'aws',
    currency: 'USD',
    monthlyUsd: roundUsd(lines.reduce((sum, l) => sum + l.monthlyUsd, 0)),
    lines,
  };
}

export interface CombinedInfraCost {
  cloudflare: CostEstimate;
  aws: CostEstimate;
  totalMonthlyUsd: number;
}

export function estimateInfraCost(
  cf: CloudflareInputs,
  aws: AwsInputs,
): CombinedInfraCost {
  const cloudflare = estimateCloudflareCost(cf);
  const awsEstimate = estimateAwsCost(aws);
  return {
    cloudflare,
    aws: awsEstimate,
    totalMonthlyUsd: roundUsd(cloudflare.monthlyUsd + awsEstimate.monthlyUsd),
  };
}

/** Realistic sample telemetry used when Cloudflare/AWS credentials are unset. */
export const SAMPLE_CLOUDFLARE_INPUTS: CloudflareInputs = {
  zones: [{ name: 'aazhi.dev', plan: 'free' }],
  workers: [
    { name: 'saeyon-orchestrator', dailyRequests: 4200 },
    { name: 'ntfy-relay', dailyRequests: 1800 },
  ],
  pages: [
    { name: 'modelopolis', monthlyBuilds: 42 },
    { name: 'aazhi-docs', monthlyBuilds: 18 },
  ],
  d1: [{ name: 'saeyon-ledger', storageGb: 0.42 }],
  r2: [{ name: 'modelopolis-snapshots', storageGb: 1.8, classAOps: 120_000, classBOps: 860_000 }],
};

export const SAMPLE_AWS_INPUTS: AwsInputs = {
  ecs: [
    {
      name: 'saeyon-prod',
      services: [
        { name: 'planner', desiredCount: 2, cpuUnits: 512, memoryMb: 1024 },
        { name: 'executor', desiredCount: 1, cpuUnits: 1024, memoryMb: 2048 },
      ],
    },
  ],
  rds: [{ identifier: 'saeyon-pg', instanceClass: 'db.t4g.micro', storageGb: 20 }],
  s3: [{ name: 'saeyon-artifacts', storageGb: 34.5, objects: 18240 }],
  ec2: [
    { id: 'i-0a1b2c3d4e', instanceType: 't3.micro', state: 'running', ebsGb: 16 },
    { id: 'i-0f6e5d4c3b', instanceType: 't3.small', state: 'stopped', ebsGb: 32 },
  ],
  secrets: ['saeyon/prod/openrouter', 'saeyon/prod/saeyon-api', 'saeyon/prod/ntfy'],
};
