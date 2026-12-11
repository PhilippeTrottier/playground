import { describe, expect, it } from 'vitest';
import { act, advance, approachSeconds, collapseSeconds, cost, createGame, currentFrame, evaluate, joints, loadFrame, memberCost, memberIndex, members, siteFor } from './core.ts';
import { alternateCodes, decode, solutions } from './scenarios.ts';
import { bridgePose, soundEvents } from './presentation.ts';
import { truss } from './simulate.ts';
import type { Game } from './core.ts';

function fitted(seed: number, design = solutions[seed]!): Game {
  let game = createGame(seed); design.forEach((material, index) => { if (material) game = act(game, { type: 'fit', index, material }); }); return game;
}
describe('Canyon span contracts and structural choices', () => {
  it('crosses every surveyed contract using legal production actions and all 81 load positions', () => {
    for (let seed = 0; seed < 120; seed++) {
      const site = siteFor(seed); let game = fitted(seed);
      expect(solutions[seed], `survey ${seed} fixture`).toHaveLength(members(site).length);
      expect(cost(site, game.design), `survey ${seed} budget`).toBeLessThanOrEqual(site.budget);
      game = act(game, { type: 'test' }); expect(game.trial!.failure, `survey ${seed} strength`).toBeNull();
      expect(game.trial!.frames).toHaveLength(81); game = advance(game, approachSeconds + 7.95); expect(game.mode).toBe('running');
      game = advance(game, .1); expect(game.mode).toBe('won'); expect(currentFrame(game)!.x).toBe(site.panels * 2); expect(game.attempts).toBe(1);
    }
  }, 20000);
  it('admits different upper and lower load paths and multiple cost/strength tradeoffs', () => {
    const site = siteFor(0); const designs = alternateCodes[0]!.map(decode);
    const silhouettes = designs.map((design) => design.reduce((sum, material, i) => sum + (material ? joints(site)[members(site)[i]!.a]!.y + joints(site)[members(site)[i]!.b]!.y : 0), 0));
    expect(silhouettes.some((height) => height > 0)).toBe(true); expect(silhouettes.some((height) => height < 0)).toBe(true);
    for (const seed of [0, 1, 2, 5, 6, 7]) {
      const options = alternateCodes[seed]!; expect(new Set(options).size).toBeGreaterThanOrEqual(2);
      options.forEach((code) => { const design = decode(code); expect(evaluate(siteFor(seed), design).failure).toBeNull(); expect(cost(siteFor(seed), design)).toBeLessThanOrEqual(siteFor(seed).budget); });
    }
  });
  it('changes the available construction and rejects roads, through-joint and overlong bars', () => {
    const geometries = new Set(Array.from({ length: 120 }, (_, seed) => JSON.stringify(joints(siteFor(seed)))));
    expect(geometries.size).toBeGreaterThanOrEqual(24);
    expect(joints(siteFor(3)).every((node) => node.y >= 0)).toBe(true); expect(joints(siteFor(4)).every((node) => node.y <= 0)).toBe(true);
    expect(memberIndex(siteFor(0), 0, 1)).toBe(-1); expect(memberIndex(siteFor(0), 0, 3)).toBe(-1);
    for (let seed = 0; seed < 120; seed++) { const site = siteFor(seed); const nodes = joints(site); for (const bar of members(site)) expect(Math.hypot(nodes[bar.a]!.x - nodes[bar.b]!.x, nodes[bar.a]!.y - nodes[bar.b]!.y)).toBeLessThanOrEqual(4.8); }
  });
  it('does not reward a bare road or permit an unlimited steel budget', () => {
    for (let seed = 0; seed < 120; seed++) {
      const site = siteFor(seed); expect(evaluate(site, createGame(seed).design).failure).not.toBeNull();
      const steel = members(site).map(() => 'steel' as const); expect(cost(site, steel)).toBeGreaterThan(site.budget);
      expect(act({ ...createGame(seed), design: steel }, { type: 'test' }).mode).toBe('build');
    }
    const cheap = evaluate(siteFor(1), truss(siteFor(1), 'both', 'timber')); expect(cheap.failure).not.toBeNull();
  }, 20000);
  it('keeps dangling joints harmless, preserves symmetry, and fixes endpoint supports', () => {
    const site = siteFor(0); const design = createGame().design; const upright = memberIndex(site, 1, 4); design[upright] = 'steel';
    const dangling = evaluate(site, design); expect(dangling.failure).not.toBeNull(); expect(Math.max(...dangling.frames.map((frame) => frame.stress[upright]!))).toBeLessThan(.0001);
    const symmetric = truss(site, 'both');
    for (const x of [.1, 1.3, 2.9]) { const left = loadFrame(site, symmetric, x); const right = loadFrame(site, symmetric, site.panels * 2 - x); expect(left.peak).toBeCloseTo(right.peak, 5); expect(left.displacement[0]).toEqual({ x: 0, y: 0 }); expect(left.displacement[site.panels]!.y).toBe(0); expect(left.displacement.every((node) => Number.isFinite(node.x + node.y))).toBe(true); }
  });
});
describe('Canyon span presentation and session lifecycle', () => {
  it('breaks the actual weak member, separates it, then drops the truck over controlled time', () => {
    const site = siteFor(0); const nodes = joints(site);
    const cheap = truss(site, 'upper', 'timber').map((material, i) => nodes[members(site)[i]!.a]!.x === nodes[members(site)[i]!.b]!.x ? null : material);
    let game = act(fitted(0, cheap), { type: 'test' });
    expect(game.trial!.failure).not.toBeNull(); game = advance(game, game.trial!.failure! / 80 * 8 + approachSeconds + .02); expect(game.mode).toBe('collapsing');
    const initial = bridgePose(game); expect(initial.broken).toBe(currentFrame(game)!.weak); expect(currentFrame(game)!.failureKind).toBe('member');
    const middleGame = advance(game, .7); const middle = bridgePose(middleGame); expect(middle.truck.y).toBeLessThan(initial.truck.y - .5); expect(middle.nodes.some((node, i) => node.y < initial.nodes[i]!.y - .4)).toBe(true);
    expect(bridgePose(middleGame, true).truck.y).toBeLessThan(initial.truck.y);
    expect(advance(middleGame, collapseSeconds).mode).toBe('lost');
    const revised = act(middleGame, { type: 'revise' }); expect(revised.mode).toBe('build'); expect(revised.design).toEqual(game.design); expect(bridgePose(revised).fall).toBe(0); expect(bridgePose(revised).broken).toBe(-1);
  });
  it('moves the truck continuously from the bank and gradually loads the road', () => {
    const building = fitted(0); const started = act(building, { type: 'test' });
    expect(bridgePose(started).truck).toEqual(bridgePose(building).truck);
    const middle = bridgePose(advance(started, approachSeconds / 2));
    expect(middle.truck.x).toBeGreaterThan(-.95); expect(middle.truck.x).toBeLessThan(0);
    expect(bridgePose(advance(started, approachSeconds)).truck.x).toBeCloseTo(0);
  });
  it('emits crack, collision and water events once at the actual transitions', () => {
    const running = act(createGame(), { type: 'test' }); const crack = advance(running, running.trial!.failure! / 80 * 8 + approachSeconds + .01);
    expect(soundEvents(running, crack)).toEqual(['snap']);
    const impact = advance(crack, .7); expect(soundEvents(crack, impact)).toEqual(['impact']);
    const splash = advance(impact, .8); expect(soundEvents(impact, splash)).toEqual(['splash']); expect(soundEvents(splash, advance(splash, .01))).toEqual([]);
    const winning = act(fitted(0), { type: 'test' }); expect(soundEvents(winning, advance(winning, approachSeconds + 8))).toEqual(['success']);
  });
  it('pauses the crossing and falling parts, cancels cleanly, and refunds construction', () => {
    let game = act(fitted(0), { type: 'test' }); game = advance(game, .7); const paused = act(game, { type: 'pause' }); expect(advance(paused, 100)).toBe(paused); expect(bridgePose(paused)).toEqual(bridgePose(game));
    expect(advance(act(paused, { type: 'pause' }), 100).mode).toBe('won');
    let falling = act(createGame(), { type: 'test' }); falling = advance(falling, falling.trial!.failure! / 80 * 8 + approachSeconds + .3); expect(falling.mode).toBe('collapsing'); const stopped = act(falling, { type: 'pause' }); expect(advance(stopped, 10)).toBe(stopped);
    const reset = act(stopped, { type: 'reset' }); expect(reset.trial).toBeNull(); expect(reset.collapse).toBe(0); expect(reset.history).toHaveLength(0);
    const fresh = createGame(); const built = act(fresh, { type: 'fit', index: 0, material: 'steel' }); expect(cost(siteFor(0), built.design)).toBe(memberCost(siteFor(0), 0, 'steel')); expect(act(built, { type: 'undo' }).design).toEqual(fresh.design); expect(cost(siteFor(0), act(built, { type: 'fit', index: 0, material: null }).design)).toBe(0);
  });
  it('rejects invalid actions and invalid survey parameters', () => {
    const game = createGame(); for (const index of [NaN, -1, 10000, .5]) expect(act(game, { type: 'fit', index, material: 'steel' })).toBe(game);
    expect(createGame(9999).site).toBe(0); expect(createGame(-1).site).toBe(0); const trial = act(game, { type: 'test' }); expect(advance(trial, Infinity)).toBe(trial); expect(advance(trial, -1)).toBe(trial); expect(act(trial, { type: 'fit', index: 0, material: 'steel' })).toBe(trial);
  });
});
