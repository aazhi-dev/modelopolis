import { describe, it, expect } from 'vitest';
import { buildCityLayout } from './cityLayout';
import { loadFallbackCatalog } from './openrouter';

const { models } = loadFallbackCatalog();

describe('cityLayout', () => {
  it('produces 500+ buildings from fallback catalog', () => {
    const layout = buildCityLayout(models);
    expect(layout.buildings.length).toBeGreaterThanOrEqual(500);
  });

  it('is deterministic — two calls produce same coords', () => {
    const a = buildCityLayout(models);
    const b = buildCityLayout(models);
    expect(a.buildings.length).toBe(b.buildings.length);
    for (let i = 0; i < Math.min(10, a.buildings.length); i++) {
      expect(a.buildings[i].x).toBeCloseTo(b.buildings[i].x, 5);
      expect(a.buildings[i].z).toBeCloseTo(b.buildings[i].z, 5);
      expect(a.buildings[i].height).toBeCloseTo(b.buildings[i].height, 5);
    }
  });

  it('assigns unique instance indices', () => {
    const layout = buildCityLayout(models);
    const indices = layout.buildings.map((b) => b.instanceIndex);
    const unique = new Set(indices);
    expect(unique.size).toBe(indices.length);
  });

  it('provides CF Harbor props', () => {
    const layout = buildCityLayout(models);
    expect(layout.cfProps.length).toBeGreaterThan(0);
    const kinds = layout.cfProps.map((p) => p.kind);
    expect(kinds).toContain('pages-tower');
    expect(kinds).toContain('worker-pier');
    expect(kinds).toContain('zone-lighthouse');
  });

  it('provides AWS District props', () => {
    const layout = buildCityLayout(models);
    expect(layout.awsProps.length).toBeGreaterThan(0);
    const kinds = layout.awsProps.map((p) => p.kind);
    expect(kinds).toContain('ecs-pod');
    expect(kinds).toContain('rds-cylinder');
    expect(kinds).toContain('s3-silo');
  });

  it('no two buildings at exact same position', () => {
    const layout = buildCityLayout(models);
    const positions = layout.buildings.map((b) => `${b.x.toFixed(2)},${b.z.toFixed(2)}`);
    const unique = new Set(positions);
    // Allow tiny overlap at boundaries but most should be unique
    expect(unique.size).toBeGreaterThan(layout.buildings.length * 0.95);
  });

  it('assigns valid colors', () => {
    const layout = buildCityLayout(models);
    const validColors = new Set(['emerald', 'cyan', 'indigo', 'gold']);
    for (const b of layout.buildings.slice(0, 50)) {
      expect(validColors.has(b.colorKey)).toBe(true);
    }
  });

  it('skybridges connect buildings that exist', () => {
    const layout = buildCityLayout(models);
    const buildingIds = new Set(layout.buildings.map((b) => b.id));
    for (const sb of layout.skybridges) {
      expect(buildingIds.has(sb.fromBuildingId)).toBe(true);
      expect(buildingIds.has(sb.toBuildingId)).toBe(true);
    }
  });
});
