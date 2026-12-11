import { describe, expect, it } from 'vitest';
import { act, advance, cost, createGame, currentFrame, evaluate, loadFrame, members, sites } from './core.ts';
import { solutions } from './scenarios.ts';
import type { Game } from './core.ts';

function fitSolution(site: number): Game {
  let game = createGame(site);
  solutions[site]!.forEach((material, index) => { game = act(game, { type: 'fit', index, material }); });
  return game;
}
describe('Canyon span production structural model', () => {
  it('completes all three contracts through real UI actions and controlled time', () => {
    sites.forEach((site, index) => {
      let game = fitSolution(index);
      expect(cost(site, game.design)).toBeLessThanOrEqual(site.budget);
      game = act(game, { type: 'test' });
      expect(game.mode).toBe('running');
      expect(game.trial!.failure).toBeNull();
      expect(game.trial!.frames).toHaveLength(81);
      for (let i = 0; i < 799; i++) game = advance(game, .01);
      expect(game.mode).toBe('running');
      game = advance(game, .02);
      expect(game.mode).toBe('won');
      expect(currentFrame(game)!.x).toBe(site.panels * 2);
      expect(game.attempts).toBe(1);
    });
  });
  it('fails bare roads and cheap trusses; reinforcement creates a measured reserve', () => {
    sites.forEach((site, index) => {
      const bare = evaluate(site, createGame(index).design);
      const cheap = evaluate(site, members(site).map((m) => m.name.includes('upright') ? null : 'timber'));
      const robust = evaluate(site, solutions[index]!);
      expect(bare.failure).not.toBeNull();
      expect(cheap.failure).not.toBeNull();
      expect(robust.failure).toBeNull();
      expect(robust.peak).toBeGreaterThan(.6);
      expect(robust.peak).toBeLessThan(1);
    });
  });
  it('handles dangling bars without granting fictitious support or nonfinite displacements', () => {
    const site = sites[1]!; const game = createGame(1);
    game.design[1] = 'steel';
    const result = evaluate(site, game.design);
    expect(result.failure).not.toBeNull();
    expect(result.frames.every((frame) => frame.displacement.every((node) => Number.isFinite(node.x + node.y)))).toBe(true);
    expect(Math.max(...result.frames.map((frame) => frame.stress[1]!))).toBeLessThan(.0001);
  });
  it('conserves mirror symmetry and keeps support displacement fixed', () => {
    const site = sites[0]!; const design = solutions[0]!;
    for (const x of [.1, 1.3, 2.9]) {
      const left = loadFrame(site, design, x); const right = loadFrame(site, design, site.panels * 2 - x);
      expect(left.peak).toBeCloseTo(right.peak, 5);
      expect(left.displacement[0]).toEqual({ x: 0, y: 0 });
      expect(left.displacement[site.panels]!.y).toBe(0);
    }
  });
});
describe('Canyon span session', () => {
  it('preserves the design after failure, allows revision, undo and restart', () => {
    let game = advance(act(createGame(), { type: 'test' }), 100);
    expect(game.mode).toBe('lost');
    expect(currentFrame(game)!.peak).toBeGreaterThan(1);
    game = act(game, { type: 'revise' });
    expect(game.mode).toBe('build');
    const original = game.design;
    game = act(game, { type: 'fit', index: 0, material: 'steel' });
    expect(cost(sites[0]!, game.design)).toBe(20);
    game = act(game, { type: 'undo' });
    expect(game.design).toEqual(original);
    game = act(game, { type: 'reset' });
    expect(game.history).toHaveLength(0);
    expect(game.trial).toBeNull();
  });
  it('rejects over-budget tests and edits while running, freezes time while paused', () => {
    let game = createGame();
    game.design = game.design.map(() => 'steel');
    expect(act(game, { type: 'test' })).toBe(game);
    game = act(fitSolution(0), { type: 'test' });
    expect(act(game, { type: 'fit', index: 0, material: null })).toBe(game);
    game = advance(game, 1);
    game = act(game, { type: 'pause' });
    expect(advance(game, 20)).toBe(game);
    game = act(game, { type: 'pause' });
    expect(advance(game, 20).mode).toBe('won');
  });
  it('rejects invalid action indices and time; refunding a member returns its full cost', () => {
    const game = createGame();
    expect(act(game, { type: 'fit', index: NaN, material: 'steel' })).toBe(game);
    expect(act(game, { type: 'fit', index: -1, material: 'steel' })).toBe(game);
    const fitted = act(game, { type: 'fit', index: 0, material: 'steel' });
    expect(cost(sites[0]!, act(fitted, { type: 'fit', index: 0, material: null }).design)).toBe(0);
    const trial = act(game, { type: 'test' });
    expect(advance(trial, Infinity)).toBe(trial);
    expect(advance(trial, -10)).toBe(trial);
    expect(createGame(999).site).toBe(0);
  });
});
