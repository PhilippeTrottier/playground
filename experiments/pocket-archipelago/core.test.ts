import { describe, expect, it } from 'vitest';
import { advanceTime, defaults, generateWorld, readSettings, settingsQuery } from './core.ts';

describe('the pocket world', () => {
  it('restores only bounded, recognized settings', () => {
    expect(readSettings('?seed=NaN&season=fire&light=moon&relief=900&grove=-8')).toEqual({ ...defaults, relief: 100, grove: 0 });
    expect(readSettings('?seed=0&grove=&relief=Infinity')).toEqual({ ...defaults, seed: 1 });
    const settings = { ...defaults, seed: 717, season: 'autumn' as const, light: 'evening' as const };
    expect(readSettings(new URLSearchParams(settingsQuery(settings)).toString())).toEqual(settings);
  });

  it('generates reproducible distinct islands with stable seasons and lighting', () => {
    const world = generateWorld(defaults);
    expect(generateWorld(defaults)).toEqual(world);
    expect(generateWorld({ ...defaults, seed: 43 }).cells).not.toEqual(world.cells);
    expect(generateWorld({ ...defaults, season: 'winter', light: 'evening' })).toEqual(world);
  });

  it('keeps every cottage and lighthouse on a flat terrace across extreme terrain', () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const relief of [0, 100]) {
        const world = generateWorld({ ...defaults, seed, relief });
        for (const site of [...world.houses, world.lighthouse]) {
          for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
              expect(world.cells.find((cell) => cell.x === site.x + dx && cell.z === site.z + dz)?.height).toBe(site.y);
            }
          }
        }
        expect(world.cells.length).toBeGreaterThan(130);
        expect(world.cells.length).toBeLessThan(650);
        expect(Math.max(...world.cells.map((cell) => cell.height))).toBeLessThanOrEqual(10);
      }
    }
  });

  it('can remove or fill the grove without placing trees inside buildings', () => {
    expect(generateWorld({ ...defaults, grove: 0 }).trees).toHaveLength(0);
    const world = generateWorld({ ...defaults, grove: 100 });
    expect(world.trees.length).toBeGreaterThan(20);
    for (const tree of world.trees) {
      expect(world.cells.find((cell) => cell.x === tree.x && cell.z === tree.z)?.height).toBe(tree.y);
      for (const site of [...world.houses, world.lighthouse]) {
        expect(Math.abs(tree.x - site.x) >= 2 || Math.abs(tree.z - site.z) >= 2).toBe(true);
      }
    }
  });

  it('pauses and clamps hidden-tab/resume motion without accumulating catch-up', () => {
    expect(advanceTime(4, 100, true, false)).toBe(4.05);
    expect(advanceTime(4, .016, false, false)).toBe(4);
    expect(advanceTime(4, .016, true, true)).toBe(4);
    expect(advanceTime(4, -1, true, false)).toBe(4);
    expect(advanceTime(4, NaN, true, false)).toBe(4);
    let time = 0;
    for (let frame = 0; frame < 36000; frame++) time = advanceTime(time, 1 / 60, true, false);
    expect(time).toBeCloseTo(600, 6);
  });
});
