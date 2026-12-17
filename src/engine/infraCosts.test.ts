import { describe, expect, it } from 'vitest';
import {
  AWS_PRICING,
  CF_PRICING,
  SAMPLE_AWS_INPUTS,
  SAMPLE_CLOUDFLARE_INPUTS,
  estimateAwsCost,
  estimateCloudflareCost,
  estimateD1Cost,
  estimateEc2Cost,
  estimateEcsCost,
  estimateInfraCost,
  estimatePagesCost,
  estimateR2Cost,
  estimateRdsCost,
  estimateS3Cost,
  estimateSecretsCost,
  estimateWorkersCost,
  estimateZonesCost,
  roundUsd,
} from './infraCosts';

describe('Cloudflare estimators', () => {
  it('free-tier resources cost $0', () => {
    const est = estimateCloudflareCost({
      zones: [{ name: 'aazhi.dev', plan: 'free' }],
      workers: [{ name: 'w', dailyRequests: 1000 }],
      pages: [{ name: 'p', monthlyBuilds: 500 }],
      d1: [{ name: 'd', storageGb: 5 }],
      r2: [{ name: 'r', storageGb: 10, classAOps: 1_000_000, classBOps: 10_000_000 }],
    });
    expect(est.monthlyUsd).toBe(0);
    expect(est.lines).toHaveLength(5);
    expect(est.freeTierHeadroom).toEqual({
      workersRequestsUsedPct: 0,
      pagesBuildsUsedPct: 100,
      r2StorageUsedPct: 100,
      d1StorageUsedPct: 100,
    });
  });

  it('zones price by plan', () => {
    const line = estimateZonesCost([
      { name: 'a', plan: 'free' },
      { name: 'b', plan: 'pro' },
      { name: 'c', plan: 'business' },
    ]);
    expect(line.monthlyUsd).toBe(CF_PRICING.zonePlanUsd.pro + CF_PRICING.zonePlanUsd.business);
  });

  it('workers bill $5 base + $0.30 per million over 10M requests', () => {
    const line = estimateWorkersCost([{ name: 'api', dailyRequests: 500_000 }]);
    // 15M monthly req -> 5M overage -> 5 + 1.5
    expect(line.monthlyUsd).toBe(6.5);
    expect(line.detail).toContain('req/mo');
    expect(line.detail).toContain('paid plan');
  });

  it('workers mark paid tier even under included requests', () => {
    expect(estimateWorkersCost([{ name: 'api', dailyRequests: 10, paid: true }]).monthlyUsd).toBe(5);
  });

  it('pages charges $20 when builds exceed 500/month', () => {
    expect(estimatePagesCost([{ name: 'p', monthlyBuilds: 500 }]).monthlyUsd).toBe(0);
    expect(estimatePagesCost([{ name: 'p', monthlyBuilds: 501 }]).monthlyUsd).toBe(20);
    expect(estimatePagesCost([{ name: 'p', monthlyBuilds: 1, plan: 'pro' }]).monthlyUsd).toBe(20);
  });

  it('D1 charges $0.75/GB beyond 5GB free', () => {
    expect(estimateD1Cost([{ name: 'd', storageGb: 5 }]).monthlyUsd).toBe(0);
    expect(estimateD1Cost([{ name: 'd', storageGb: 7 }]).monthlyUsd).toBe(1.5);
  });

  it('R2 charges storage beyond 10GB and class A/B op overages', () => {
    const line = estimateR2Cost([
      { name: 'r', storageGb: 20, classAOps: 2_000_000, classBOps: 20_000_000 },
    ]);
    // storage: 10 * 0.015 = 0.15; class A: 1M * $4.5/M = 4.5; class B: 10M * $0.36/M = 3.6
    expect(line.monthlyUsd).toBe(8.25);
  });

  it('handles empty inputs as $0 with zero headroom usage', () => {
    const est = estimateCloudflareCost({});
    expect(est.monthlyUsd).toBe(0);
    expect(est.freeTierHeadroom?.workersRequestsUsedPct).toBe(0);
  });
});

describe('AWS estimators', () => {
  it('ECS Fargate bills vCPU-hours and GB-hours at list prices', () => {
    const line = estimateEcsCost([
      {
        name: 'c',
        services: [{ name: 'svc', desiredCount: 2, cpuUnits: 1024, memoryMb: 2048 }],
      },
    ]);
    const vcpuHours = 2 * 730;
    const gbHours = 2 * 2 * 730;
    const expected =
      vcpuHours * AWS_PRICING.fargateVcpuHourUsd + gbHours * AWS_PRICING.fargateGbHourUsd;
    expect(line.monthlyUsd).toBe(roundUsd(expected));
    expect(line.detail).toContain('1 service(s), 2 task(s)');
  });

  it('ECS enforces Fargate minimums for tiny tasks', () => {
    const line = estimateEcsCost([
      { name: 'c', services: [{ name: 'tiny', desiredCount: 1, cpuUnits: 128, memoryMb: 256 }] },
    ]);
    const expected = 0.25 * 730 * AWS_PRICING.fargateVcpuHourUsd + 0.5 * 730 * AWS_PRICING.fargateGbHourUsd;
    expect(line.monthlyUsd).toBe(roundUsd(expected));
  });

  it('RDS includes instance hours + storage and doubles for multi-AZ', () => {
    const single = estimateRdsCost([{ identifier: 'db', instanceClass: 'db.t4g.micro', storageGb: 20 }]);
    const expected =
      AWS_PRICING.rdsHourlyUsd['db.t4g.micro'] * 730 + 20 * AWS_PRICING.rdsStoragePerGbUsd;
    expect(single.monthlyUsd).toBe(roundUsd(expected));

    const multi = estimateRdsCost([
      { identifier: 'db', instanceClass: 'db.t4g.micro', storageGb: 20, multiAz: true },
    ]);
    expect(multi.monthlyUsd).toBe(roundUsd(expected * 2));
  });

  it('RDS falls back to db.t4g.micro pricing for unknown classes', () => {
    const unknown = estimateRdsCost([{ identifier: 'db', instanceClass: 'db.unknown', storageGb: 0 }]);
    const micro = estimateRdsCost([{ identifier: 'db', instanceClass: 'db.t4g.micro', storageGb: 0 }]);
    expect(unknown.monthlyUsd).toBe(micro.monthlyUsd);
  });

  it('S3 bills standard storage per GB', () => {
    expect(estimateS3Cost([{ name: 'b', storageGb: 100 }]).monthlyUsd).toBe(2.3);
  });

  it('EC2 charges running instances by the hour and stopped ones only for EBS', () => {
    const running = estimateEc2Cost([
      { id: 'i-1', instanceType: 't3.micro', state: 'running', ebsGb: 0 },
    ]);
    expect(running.monthlyUsd).toBe(roundUsd(AWS_PRICING.ec2HourlyUsd['t3.micro'] * 730));
    const stopped = estimateEc2Cost([
      { id: 'i-2', instanceType: 't3.micro', state: 'stopped', ebsGb: 100 },
    ]);
    expect(stopped.monthlyUsd).toBe(8);
    expect(stopped.detail).toContain('0 running, 1 stopped');
  });

  it('Secrets Manager charges $0.40 per secret', () => {
    expect(estimateSecretsCost(['a', 'b', 'c']).monthlyUsd).toBe(1.2);
  });

  it('estimateAwsCost sums all five service lines', () => {
    const est = estimateAwsCost({
      ecs: [{ name: 'c', services: [{ name: 's', desiredCount: 1, cpuUnits: 512, memoryMb: 1024 }] }],
      rds: [{ identifier: 'db', instanceClass: 'db.t4g.micro', storageGb: 20 }],
      s3: [{ name: 'b', storageGb: 10 }],
      ec2: [{ id: 'i', instanceType: 't3.micro', state: 'running' }],
      secrets: ['one'],
    });
    expect(est.lines.map((l) => l.resource)).toEqual(['ecs', 'rds', 's3', 'ec2', 'secrets']);
    const sum = roundUsd(est.lines.reduce((s, l) => s + l.monthlyUsd, 0));
    expect(est.monthlyUsd).toBe(sum);
    expect(est.provider).toBe('aws');
  });
});

describe('combined estimate + sample telemetry', () => {
  it('estimateInfraCost combines Cloudflare and AWS totals', () => {
    const combined = estimateInfraCost(SAMPLE_CLOUDFLARE_INPUTS, SAMPLE_AWS_INPUTS);
    expect(combined.cloudflare.provider).toBe('cloudflare');
    expect(combined.aws.provider).toBe('aws');
    expect(combined.totalMonthlyUsd).toBe(
      roundUsd(combined.cloudflare.monthlyUsd + combined.aws.monthlyUsd),
    );
    expect(combined.totalMonthlyUsd).toBeGreaterThan(0);
    expect(combined.cloudflare.freeTierHeadroom?.workersRequestsUsedPct).toBeGreaterThan(0);
  });

  it('sample telemetry covers every spec resource type', () => {
    expect(SAMPLE_CLOUDFLARE_INPUTS.zones?.length).toBeGreaterThan(0);
    expect(SAMPLE_CLOUDFLARE_INPUTS.workers?.length).toBeGreaterThan(0);
    expect(SAMPLE_CLOUDFLARE_INPUTS.pages?.length).toBeGreaterThan(0);
    expect(SAMPLE_CLOUDFLARE_INPUTS.d1?.length).toBeGreaterThan(0);
    expect(SAMPLE_CLOUDFLARE_INPUTS.r2?.length).toBeGreaterThan(0);
    expect(SAMPLE_AWS_INPUTS.ecs?.length).toBeGreaterThan(0);
    expect(SAMPLE_AWS_INPUTS.rds?.length).toBeGreaterThan(0);
    expect(SAMPLE_AWS_INPUTS.s3?.length).toBeGreaterThan(0);
    expect(SAMPLE_AWS_INPUTS.ec2?.length).toBeGreaterThan(0);
    expect(SAMPLE_AWS_INPUTS.secrets?.length).toBeGreaterThan(0);
  });
});
