import { describe, expect, it } from 'vitest';
import { act, advance, aligned, cost, createGame, evaluate, forecast, positions, siteFor, sites, snapshot } from './core.ts';
import type { Floor, Game, Piece } from './core.ts';
import { towerPose } from './motion.ts';

// Deliberately different construction styles. These also survive the weather
// bounds, so fresh seed checks do not depend on solving during a test.
const designs: [Piece, number][][] = [
  [['truss', -1], ['open', -1], ['truss', 1], ['open', 1]],
  [['open', 0], ['open', -1], ['truss', 0], ['collar', -1], ['open', 0]],
  [['truss', 0], ['truss', 1], ['open', 1], ['collar', -1], ['open', 0]],
  [['truss', 0], ['truss', 0], ['truss', -1], ['truss', 1], ['collar', 0], ['open', -1]],
  [['collar', 1], ['collar', -1], ['truss', 0], ['collar', -1], ['truss', 1], ['open', 1], ['open', 1]],
];
function buildSolution(site: number, seed = 0): Game {
  let game = createGame(site, seed);
  const mirror = Math.sign(siteFor(game).gusts[0]!) === Math.sign(sites[site]!.gusts[0]!) ? 1 : -1;
  for (const [floor, [piece, shift]] of designs[site]!.entries()) {
    game = act(game, { type: 'piece', floor, piece });
    game = act(game, { type: 'shift', floor, shift: shift * mirror });
  }
  return game;
}

describe('windward structural decisions', () => {
  it('calculates gravity and wind in a hand-computable tower', () => {
    const floors: Floor[] = [{ piece: 'open', shift: 1 }];
    expect(evaluate(floors, 2).loads[0]!.moment).toBeCloseTo(.45 * 2 * .65 * .65 + 1.7 * .42);
    expect(positions([{ piece: 'open', shift: -1 }, { piece: 'open', shift: 1 }])).toEqual([-.42, 0]);
  });
  it('mirrors wind and lean symmetrically', () => {
    const floors: Floor[] = [{ piece: 'collar', shift: -1 }, { piece: 'truss', shift: 0 }, { piece: 'open', shift: 1 }];
    expect(evaluate(floors, 2).peak).toBeCloseTo(evaluate(floors.map((f) => ({ ...f, shift: -f.shift })), -2).peak);
  });
  it('makes a heavy eccentric crown load its lower connection and shelter reduce wind', () => {
    const floors: Floor[] = [{ piece: 'truss', shift: 0 }, { piece: 'open', shift: 1 }];
    expect(evaluate(floors, 0, { payload: 2, exposure: [1, 1] }).peak).toBeGreaterThan(evaluate(floors, 0).peak);
    expect(evaluate(floors, 2, { payload: .7, exposure: [.5, .5] }).peak).toBeLessThan(evaluate(floors, 2).peak);
  });
  it('preserves reverse-wind risk when lean offsets the first gust', () => {
    const floors = Array.from({ length: 5 }, (_, i) => ({ piece: 'open' as const, shift: i === 0 ? -1 : 0 }));
    expect(evaluate(floors, 1.7).safe).toBe(true);
    expect(evaluate(floors, -1.7).safe).toBe(false);
  });
  it('requires both the budget and lantern berth before launching', () => {
    const game = createGame(1);
    expect(aligned(game)).toBe(false); expect(act(game, { type: 'test' })).toBe(game);
    const solution = buildSolution(4);
    const expensive = act(solution, { type: 'piece', floor: 6, piece: 'collar' });
    expect(act(expensive, { type: 'test' })).toBe(expensive);
  });
});

describe('complete sea trials and replay', () => {
  it.each(sites.map((site, i) => [site.name, i] as const))('supports a complete nontrivial design at %s', (_, index) => {
    const game = buildSolution(index);
    expect(cost(game.floors)).toBeLessThanOrEqual(siteFor(game).budget); expect(aligned(game)).toBe(true); expect(forecast(game).safe).toBe(true);
    const start = act(game, { type: 'test' });
    const fast = advance(start, 100);
    let stepped = start;
    for (let tick = 0; tick < 1000; tick++) stepped = advance(stepped, 1 / 60);
    expect(fast.mode).toBe('won'); expect(stepped.mode).toBe('won'); expect(fast.elapsed).toBe(stepped.elapsed); expect(snapshot(fast)).toContain('won');
  });
  it('keeps reproducible generated briefs solvable across held-out seeds', () => {
    for (let seed = 1; seed < 500; seed += 7) for (let site = 0; site < sites.length; site++) {
      const game = buildSolution(site, seed * 1999);
      expect(forecast(game).safe, `seed ${game.seed}, site ${site}`).toBe(true);
      expect(advance(act(game, { type: 'test' }), 100).mode).toBe('won');
      expect(siteFor(game)).toEqual(siteFor(createGame(site, game.seed)));
    }
  });
  it('changes wind direction, loads and feasible constructions across weather briefs', () => {
    const base = createGame(4); const fresh = createGame(4, 37);
    expect(siteFor(base).reach).not.toBe(siteFor(fresh).reach);
    expect(siteFor(base).payload).not.toBe(siteFor(fresh).payload);
    expect(forecast(base).peak).not.toBe(forecast(fresh).peak);
    const first = buildSolution(4); const mirrored = buildSolution(4, 37);
    expect(first.floors).not.toEqual(mirrored.floors);
    expect(advance(act(first, { type: 'test' }), 100).mode).toBe('won');
    expect(advance(act(mirrored, { type: 'test' }), 100).mode).toBe('won');
  });
  it('fails at the weak connection and preserves the blueprint through revision', () => {
    const failed = advance(act(createGame(), { type: 'test' }), 100);
    expect(failed.mode).toBe('lost'); expect(failed.elapsed).toBe(1.5); expect(failed.report!.peak).toBeGreaterThan(1);
    const revised = act(failed, { type: 'revise' });
    expect(revised.floors).toEqual(failed.floors); expect(revised.attempts).toBe(1); expect(revised.report).toBeNull();
    expect(act(revised, { type: 'reset' })).toEqual(createGame());
  });
  it('checks every crossed gust and freezes simulation on pause', () => {
    const game = createGame(2);
    game.floors = [{ piece: 'truss', shift: 1 }, { piece: 'truss', shift: 1 }, { piece: 'open', shift: 1 }, { piece: 'open', shift: -1 }, { piece: 'collar', shift: -1 }];
    const site = siteFor(game);
    expect(evaluate(game.floors, site.gusts[0]!, site).safe).toBe(true);
    expect(evaluate(game.floors, site.gusts[1]!, site).safe).toBe(false);
    const start = act(game, { type: 'test' });
    const fast = advance(start, 100);
    let stepped = start;
    for (let i = 0; i < 600; i++) stepped = advance(stepped, 1 / 60);
    expect(fast.mode).toBe('lost'); expect(fast.elapsed).toBeCloseTo(3.9); expect(fast.elapsed).toBe(stepped.elapsed); expect(fast.report).toEqual(stepped.report);
    const paused = act(advance(act(buildSolution(4), { type: 'test' }), .7), { type: 'pause' });
    expect(advance(paused, 100)).toBe(paused);
    expect(advance(act(paused, { type: 'pause' }), 100).mode).toBe('won');
  });
  it('ignores invalid inputs and locks construction during a trial', () => {
    const game = createGame(999, -1); expect(game.site).toBe(0); expect(game.seed).toBe(0);
    expect(act(game, { type: 'shift', floor: 0, shift: 2 })).toBe(game);
    expect(act(game, { type: 'shift', floor: -1, shift: 0 })).toBe(game);
    const start = act(game, { type: 'test' });
    expect(act(start, { type: 'piece', floor: 0, piece: 'collar' })).toBe(start);
    expect(advance(start, Number.NaN)).toBe(start); expect(advance(start, -1)).toBe(start);
  });
});

describe('continuous tower presentation', () => {
  it('bends through different intermediate positions before breaking', () => {
    const game = act(createGame(), { type: 'test' });
    const initial = towerPose(game, 0, false);
    const midway = towerPose(advance(game, .45), 0, false);
    const later = towerPose(advance(game, 1), 0, false);
    expect(midway.at(-1)!.x).toBeGreaterThan(initial.at(-1)!.x);
    expect(later.at(-1)!.bend).not.toBe(midway.at(-1)!.bend);
  });
  it('fractures continuously at the weak floor, topples, and comes to rest', () => {
    const failed = advance(act(createGame(), { type: 'test' }), 1.5);
    const atBreak = towerPose(failed, 0, false);
    const before = towerPose({ ...failed, mode: 'test' }, 0, false);
    expect(atBreak).toEqual(before);
    const falling = towerPose(failed, .55, false); const fallen = towerPose(failed, 1.6, false);
    expect(Math.abs(falling[0]!.angle)).toBeGreaterThan(.2);
    expect(Math.abs(falling[0]!.angle)).toBeLessThan(Math.abs(fallen[0]!.angle));
    expect(fallen.at(-1)!.y).toBeLessThan(falling.at(-1)!.y);
    expect(fallen.at(-1)!.y).toBeLessThan(1.2);
  });
  it('keeps the lower tower standing when a higher connection fails', () => {
    const failed = advance(act(createGame(), { type: 'test' }), 100);
    const report = { ...failed.report!, weakFloor: 2 };
    const before = towerPose({ ...failed, report }, 0, false);
    const after = towerPose({ ...failed, report }, .9, false);
    expect(after.slice(0, 2)).toEqual(before.slice(0, 2)); expect(after[2]!.angle).not.toBe(0);
  });
  it('restrains reduced-motion sway while retaining a readable fall and clean revision', () => {
    const trial = advance(act(createGame(), { type: 'test' }), 1);
    expect(towerPose(trial, 0, true).at(-1)!.x).toBeLessThan(towerPose(trial, 0, false).at(-1)!.x);
    const failed = advance(trial, 100);
    expect(towerPose(failed, .7, true).at(-1)!.y).toBeLessThan(1.2);
    const revised = act(failed, { type: 'revise' });
    expect(towerPose(revised, 2, false)).toEqual(towerPose(createGame(), 0, false));
  });
});
