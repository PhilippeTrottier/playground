import { describe, expect, it } from 'vitest';
import { generateContract } from './contracts.ts';
import { manifest, simulate, snapshot, totalParcels } from './core.ts';

function signature(seed: number): string {
  const { level } = generateContract(seed);
  return JSON.stringify({ tiles: level.tiles, solution: level.solution });
}

describe('Evaluated cargo contracts', () => {
  it('produces reproducible contracts with relevant choices, sparse winning configurations and no idle solution', () => {
    for (const seed of [0, 1, 2, 3, 4, 61, 0xffffffff]) {
      const contract = generateContract(seed);
      expect(generateContract(seed)).toEqual(contract);
      const { level, quality } = contract;
      const game = simulate(level, level.solution);
      expect(game.status, snapshot(game)).toBe('won');
      expect(game.delivered).toEqual(manifest(level));
      expect(totalParcels(level)).toBeGreaterThanOrEqual(6);
      expect(simulate(level, {}).status).toBe('jammed');
      expect(quality.essentialJunctions).toBeGreaterThanOrEqual(4);
      expect(quality.solutions / quality.configurations).toBeLessThanOrEqual(.125);
      expect(quality.peakTraffic).toBeGreaterThanOrEqual(3);
      expect(quality.clearBeats).toBeLessThanOrEqual(64);
      if (contract.family === 'Priority merge' || contract.family === 'Two-way depot') expect(quality.collisionFailures).toBeGreaterThanOrEqual(2);
    }
  });

  it('passes held-out seeds and varies dispatch order, switch behavior, phases and timing across all families', () => {
    const contracts = Array.from({ length: 128 }, (_, index) => generateContract(10000 + index * 7919));
    expect(new Set(contracts.map((contract) => contract.family)).size).toBe(4);
    expect(new Set(contracts.map((contract) => JSON.stringify(contract.level.tiles))).size).toBe(128);
    const patterns = new Set(contracts.map(({ level }) => level.tiles.flatMap((tile) => tile?.kind === 'source'
      ? [tile.dispatches.map((item) => item.cargo).join('')] : []).join('/')));
    expect(patterns.size).toBeGreaterThan(70);
    const switchKinds = new Set(contracts.map(({ level }) => level.tiles.flatMap((tile) => tile?.kind === 'junction' ? [Number(tile.alternating)] : []).join('')));
    expect(switchKinds.size).toBeGreaterThan(8);
    expect(contracts.every(({ quality }) => quality.essentialJunctions >= 4 && quality.clearBeats <= 64)).toBe(true);
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(signature)).size).toBe(8);
  });
});
