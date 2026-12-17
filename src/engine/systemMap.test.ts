import { describe, it, expect } from 'vitest';
import { loadFallbackCatalog } from './openrouter';
import { buildSystemWorld, groupModelsIntoGuilds, resolveGuildId } from './systemMap';

const { models } = loadFallbackCatalog();

describe('systemMap', () => {
  it('groups all OpenRouter models into provider guild towers', () => {
    const guilds = groupModelsIntoGuilds(models);
    expect(guilds.length).toBeGreaterThanOrEqual(8);
    const totalGrouped = guilds.reduce((sum, g) => sum + g.models.length, 0);
    expect(totalGrouped).toBe(models.length);
  });

  it('routes free models into the free-eco guild and vendor models to their guild', () => {
    expect(resolveGuildId('google/gemini-2.0-flash:free', true)).toBe('free-eco');
    expect(resolveGuildId('anthropic/claude-sonnet-4', false)).toBe('anthropic');
    expect(resolveGuildId('deepseek/deepseek-chat', false)).toBe('deepseek');
  });

  it('places Saeyon citadel nodes, integration stations, repo drydocks, and infra facilities with breathing room', () => {
    const world = buildSystemWorld({ models });
    const ids = new Set(world.nodes.map((n) => n.id));
    expect(ids.has('command-spire')).toBe(true);
    expect(ids.has('planner-dome')).toBe(true);
    expect(ids.has('kaavalan-tower')).toBe(true);
    expect(ids.has('reviewer-gate')).toBe(true);
    expect(ids.has('infra-aws')).toBe(true);
    expect(ids.has('infra-cf')).toBe(true);

    // Every pair of landmarks has generous spacing (>25m) so there is zero pixel clutter
    for (let i = 0; i < world.nodes.length; i++) {
      for (let j = i + 1; j < world.nodes.length; j++) {
        const a = world.nodes[i];
        const b = world.nodes[j];
        const dist = Math.hypot(a.x - b.x, a.z - b.z);
        expect(dist).toBeGreaterThan(25);
      }
    }
  });

  it('wires hiring cables from role bays to provider guilds and closed transit routes', () => {
    const world = buildSystemWorld({ models });
    expect(world.hiringCables.length).toBeGreaterThan(0);
    expect(world.routes.length).toBeGreaterThan(0);
    for (const r of world.routes) {
      expect(r.waypoints.length).toBe(5);
      expect(r.waypoints[0]).toEqual(r.waypoints[4]);
    }
  });
});
