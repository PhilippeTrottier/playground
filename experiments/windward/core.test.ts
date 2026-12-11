import { describe, expect, it } from 'vitest';
import { act, advance, cost, createGame, evaluate, forecast, positions, sites, snapshot } from './core.ts';
import type { Floor, Game, Piece } from './core.ts';

const solutions: Piece[][] = [
  ['truss', 'open', 'open', 'open'],
  ['open', 'open', 'open', 'open', 'open'],
  ['truss', 'open', 'open', 'open', 'open'],
  ['truss', 'truss', 'open', 'collar', 'open', 'open'],
  ['collar', 'collar', 'truss', 'truss', 'open', 'open', 'open'],
];
function buildSolution(site: number): Game {
  let game = createGame(site);
  for (const [floor, piece] of solutions[site]!.entries()) game = act(game, { type: 'piece', floor, piece });
  if (site === 1) game = act(game, { type: 'shift', floor: 0, shift: -1 });
  if (site === 2) game = act(game, { type: 'shift', floor: 4, shift: -1 });
  return game;
}

describe('windward structural rules', () => {
  it('calculates wind and gravity moments in a hand-computable one-floor tower', () => {
    const centered: Floor[] = [{ piece: 'open', shift: 0 }];
    expect(evaluate(centered, 2).loads[0]!.moment).toBeCloseTo(.45 * 2 * .65 * .65);
    const leaning: Floor[] = [{ piece: 'open', shift: 1 }];
    expect(evaluate(leaning, 2).loads[0]!.moment).toBeCloseTo(.45 * 2 * .65 * .65 + 1.7 * .42);
    expect(positions([{ piece: 'open', shift: -1 }, { piece: 'open', shift: 1 }])).toEqual([-.42, 0]);
  });
  it('mirrors wind and lean symmetrically', () => {
    const floors: Floor[] = [{ piece: 'collar', shift: -1 }, { piece: 'truss', shift: 0 }, { piece: 'open', shift: 1 }];
    const mirror = floors.map((f) => ({ ...f, shift: -f.shift }));
    expect(evaluate(floors, 2).peak).toBeCloseTo(evaluate(mirror, -2).peak);
  });
  it('makes a top collar heavier on an eccentric lower connection', () => {
    const light: Floor[] = [{ piece: 'truss', shift: 0 }, { piece: 'open', shift: 1 }];
    const heavy: Floor[] = [{ piece: 'truss', shift: 0 }, { piece: 'collar', shift: 1 }];
    expect(evaluate(heavy, 0).loads[0]!.moment).toBeGreaterThan(evaluate(light, 0).loads[0]!.moment);
  });
  it('rewards leaning into a one-way gust while exposing the reverse-wind risk', () => {
    const game = act(createGame(1), { type: 'shift', floor: 0, shift: -1 });
    expect(forecast(game).safe).toBe(true);
    expect(evaluate(game.floors, -1.7).safe).toBe(false);
  });
});

describe('complete sea trials', () => {
  it.each(sites.map((site, i) => [site.name, i] as const))('has a verified, within-budget solution for %s', (_, index) => {
    const game = buildSolution(index);
    expect(cost(game.floors)).toBeLessThanOrEqual(sites[index]!.budget);
    expect(forecast(game).safe).toBe(true);
    const start = act(game, { type: 'test' });
    const fast = advance(start, 100);
    let stepped = start;
    for (let tick = 0; tick < 1000; tick++) stepped = advance(stepped, 1 / 60);
    expect(fast.mode).toBe('won');
    expect(stepped.mode).toBe('won');
    expect(fast.elapsed).toBe(stepped.elapsed);
    expect(snapshot(fast)).toContain('won');
  });
  it.each(sites.map((site, i) => [site.name, i] as const))('fails an unmodified tower at %s and supports revision', (_, index) => {
    const failed = advance(act(createGame(index), { type: 'test' }), 100);
    expect(failed.mode).toBe('lost');
    expect(failed.report!.peak).toBeGreaterThan(1);
    expect(failed.elapsed).toBe(1.5);
    const revised = act(failed, { type: 'revise' });
    expect(revised.mode).toBe('build');
    expect(revised.floors).toEqual(failed.floors);
    expect(revised.attempts).toBe(1);
    expect(act(revised, { type: 'reset' })).toEqual(createGame(index));
  });
  it('does not skip a later failing gust when time advances in one large step', () => {
    let game = createGame(2);
    game = act(game, { type: 'shift', floor: 0, shift: -1 });
    expect(evaluate(game.floors, sites[2]!.gusts[0]!).safe).toBe(true);
    expect(evaluate(game.floors, sites[2]!.gusts[1]!).safe).toBe(false);
    const end = advance(act(game, { type: 'test' }), 100);
    expect(end.mode).toBe('lost');
    expect(end.elapsed).toBeCloseTo(3.9);
    expect(end.report!.gust).toBe(-1.5);
  });
  it('blocks over-budget trials, locks construction during testing, and pauses exactly', () => {
    let game = createGame();
    for (let floor = 0; floor < 4; floor++) game = act(game, { type: 'piece', floor, piece: 'collar' });
    expect(act(game, { type: 'test' })).toBe(game);
    const test = act(buildSolution(4), { type: 'test' });
    expect(act(test, { type: 'shift', floor: 0, shift: 1 })).toBe(test);
    const paused = act(advance(test, .7), { type: 'pause' });
    expect(advance(paused, 100)).toBe(paused);
    expect(advance(act(paused, { type: 'pause' }), 100).mode).toBe('won');
  });
  it('ignores invalid actions and time without corrupting a run', () => {
    const game = createGame(999);
    expect(game.site).toBe(0);
    expect(act(game, { type: 'shift', floor: 0, shift: 2 })).toBe(game);
    expect(act(game, { type: 'shift', floor: -1, shift: 0 })).toBe(game);
    const test = act(game, { type: 'test' });
    expect(advance(test, Number.NaN)).toBe(test);
    expect(advance(test, -1)).toBe(test);
  });
});
