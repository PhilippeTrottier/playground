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
    for (let seed = 1; seed <= 100; seed++) for (const relief of [0, 100]) {
      const world = generateWorld({ ...defaults, seed, relief });
      for (const site of [...world.houses, world.lighthouse]) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        expect(world.cells.find((cell) => cell.x === site.x + dx && cell.z === site.z + dz)?.height).toBe(site.y);
      }
      expect(world.cells.length).toBeGreaterThan(130);
      expect(world.cells.length).toBeLessThan(650);
      expect(Math.max(...world.cells.map((cell) => cell.height))).toBeLessThanOrEqual(10);
    }
  });
  it('packs separated terraces on a constrained low-relief seed', () => {
    const world = generateWorld({ ...defaults, seed: 50976, relief: 0 });
    const sites = [...world.houses, world.lighthouse]; expect(sites).toHaveLength(4);
    for (const [i, site] of sites.entries()) {
      for (const other of sites.slice(i + 1)) expect(Math.hypot(site.x - other.x, site.z - other.z)).toBeGreaterThanOrEqual(4.8);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) expect(world.cells.find((cell) => cell.x === site.x + dx && cell.z === site.z + dz)?.height).toBe(site.y);
    }
  });
  it('can remove or fill the grove without placing trees inside buildings', () => {
    expect(generateWorld({ ...defaults, grove: 0 }).trees).toHaveLength(0);
    const world = generateWorld({ ...defaults, grove: 100 });
    expect(world.trees.length).toBeGreaterThan(20);
    for (const tree of world.trees) {
      expect(world.cells.find((cell) => cell.x === tree.x && cell.z === tree.z)?.height).toBe(tree.y);
      for (const site of [...world.houses, world.lighthouse]) expect(Math.abs(tree.x - site.x) >= 2 || Math.abs(tree.z - site.z) >= 2).toBe(true);
    }
  });
  it('varies composition while preserving routes, crown clearance and clear moorings', () => {
    const layouts = new Set<string>(); const dockDirections = new Set<number>();
    for (let seed = 1001; seed <= 1120; seed++) for (const relief of [0, 55, 100]) {
      const world = generateWorld({ ...defaults, seed, relief, grove: 100 });
      const cells = new Map(world.cells.map((cell) => [`${cell.x},${cell.z}`, cell]));
      const paths = new Set(world.paths.map((cell) => `${cell.x},${cell.z}`));
      const reached = new Set<string>(); const queue = [`${world.dock.x},${world.dock.z}`];
      while (queue.length) {
        const current = queue.pop()!; if (reached.has(current)) continue; reached.add(current);
        const cell = cells.get(current)!;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const next = `${cell.x + dx!},${cell.z + dz!}`; if (paths.has(next) && !reached.has(next)) queue.push(next);
        }
      }
      for (const site of [...world.houses, world.lighthouse]) expect(reached.has(`${site.x},${site.z}`)).toBe(true);
      for (const [i, tree] of world.trees.entries()) {
        for (const other of world.trees.slice(i + 1)) expect(Math.hypot(tree.x - other.x, tree.z - other.z)).toBeGreaterThanOrEqual((tree.size + other.size) * .95 + .15);
        for (const path of world.paths) expect(Math.hypot(tree.x - path.x, tree.z - path.z)).toBeGreaterThanOrEqual(1.1);
      }
      const dx = Math.round(Math.sin(world.dock.rotation)); const dz = Math.round(Math.cos(world.dock.rotation));
      for (const step of [2, 3, 4]) for (const side of [-2, -1, 0, 1, 2]) expect(cells.has(`${world.dock.x + dx * step + dz * side},${world.dock.z + dz * step - dx * side}`)).toBe(false);
      if (relief === 55) { layouts.add(JSON.stringify(world.houses.map((site) => [site.x, site.z, site.rotation]))); dockDirections.add(world.dock.rotation); }
    }
    expect(layouts.size).toBeGreaterThan(115); expect(dockDirections.size).toBe(4);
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
