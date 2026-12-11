import { describe, expect, it } from 'vitest';
import { act, capacity, cargoValue, createGame, depth, dockX, emergencyRescue, maxFuel, returnDistance, snapshot } from './core.ts';
import { runCampaign } from './simulate.ts';

function started(seed = 427) { const game = createGame(seed); act(game, 'launch'); return game; }

describe('Ember depths production rules', () => {
  it('reproduces surveys, reserves safe starter veins, and has one recoverable relic', () => {
    const a = createGame(51);
    expect(a).toEqual(createGame(51));
    expect(a.grid).not.toEqual(createGame(52).grid);
    expect(a.grid[3]!.slice(2, 9)).toEqual(Array(7).fill('copper'));
    expect(a.grid.flat().filter((tile) => tile === 'relic')).toHaveLength(1);
    expect(createGame(NaN).seed).toBe(427);
  });
  it('drills, collects, and banks at the dock without advancing realtime', () => {
    const game = started();
    act(game, 'down');
    expect(snapshot(game)).toMatchObject({ position: [5, 1], fuel: 107, heat: 9, cargo: ['copper'], returnCost: 1 });
    expect(cargoValue(game)).toBe(8);
    act(game, 'return');
    expect(game).toMatchObject({ y: 0, credits: 8, earned: 8, heat: 0, fuel: 110, cargo: [], trips: 1 });
  });
  it('pauses every action, resumes without costs, and rejects boundary movement', () => {
    const game = started();
    act(game, 'pause');
    const before = snapshot(game);
    expect(act(game, 'down')).toBe(false);
    expect(snapshot(game)).toEqual(before);
    act(game, 'pause');
    expect(act(game, 'up')).toBe(false);
    expect(game.fuel).toBe(110);
    expect(game.turns).toBe(0);
  });
  it('makes basalt, cargo capacity, and drill requirements non-destructive blockers', () => {
    const game = started();
    game.grid[1]![dockX] = 'basalt';
    expect(act(game, 'down')).toBe(false);
    expect(game.grid[1]![dockX]).toBe('basalt');
    game.grid[1]![dockX] = 'copper';
    game.cargo = Array.from({ length: capacity(game) }, () => 'gold');
    expect(act(game, 'down')).toBe(false);
    expect(game.grid[1]![dockX]).toBe('copper');
    expect(game.fuel).toBe(110);
  });
  it('fits upgrades only with banked credits at the dock, with bounded levels', () => {
    const game = started();
    game.credits = 200;
    expect(act(game, 'tank')).toBe(true);
    expect(maxFuel(game)).toBe(165);
    expect(game.credits).toBe(170);
    expect(act(game, 'tank')).toBe(true);
    expect(maxFuel(game)).toBe(220);
    expect(act(game, 'tank')).toBe(false);
    act(game, 'down');
    expect(act(game, 'hold')).toBe(false);
    expect(game.upgrades.hold).toBe(0);
  });
  it('finds the shortest drilled return route, including lateral tunnels', () => {
    const game = started();
    game.grid[1]![5] = 'air'; game.grid[2]![5] = 'air'; game.grid[2]![6] = 'air';
    game.x = 6; game.y = 2;
    expect(returnDistance(game)).toBe(3);
    game.fuel = 2;
    expect(act(game, 'return')).toBe(false);
    expect(game.y).toBe(2);
    game.fuel = 3;
    expect(act(game, 'return')).toBe(true);
    expect(game.fuel).toBe(maxFuel(game));
  });
  it('cools with a fuel cost, rescues on overheating, and ends after three failures', () => {
    const game = started();
    act(game, 'down'); game.heat = 80;
    act(game, 'cool');
    expect(game.heat).toBe(42);
    expect(game.fuel).toBe(105);
    game.grid[2]![dockX] = 'vent'; game.heat = 75;
    act(game, 'down');
    expect(game).toMatchObject({ y: 0, hull: 2, cargo: [], rescued: 1, phase: 'mining' });
    act(game, 'down'); emergencyRescue(game);
    act(game, 'down'); game.fuel = 0; act(game, 'down');
    expect(game.phase).toBe('lost');
    expect(act(game, 'down')).toBe(false);
    expect(createGame(game.seed)).toMatchObject({ hull: 3, phase: 'ready', rescued: 0 });
  });
  it('requires two relic slots and only wins after bringing it to the surface', () => {
    const game = started();
    game.upgrades.drill = 2;
    for (let y = 1; y < depth; y++) game.grid[y]![dockX] = 'air';
    game.y = depth - 1;
    game.fuel = 100;
    game.cargo = Array.from({ length: 5 }, () => 'copper');
    expect(act(game, 'down')).toBe(false);
    game.cargo = [];
    expect(act(game, 'down')).toBe(true);
    expect(game.relic).toBe(true);
    expect(game.phase).toBe('mining');
    act(game, 'return');
    expect(game.phase).toBe('won');
    expect(act(game, 'down')).toBe(false);
  });
  it('leaves a rescued relic recoverable instead of silently losing the win condition', () => {
    const game = started();
    game.y = depth; game.relic = true; game.grid[depth]![dockX] = 'air';
    emergencyRescue(game);
    expect(game.relic).toBe(false);
    expect(game.grid[depth]![dockX]).toBe('relic');
  });
  it('completes representative campaigns through the same public action interface', () => {
    for (const policy of ['cautious', 'direct', 'greedy'] as const) {
      for (const seed of [427, 19, 2026, 9211]) {
        const { game, actions } = runCampaign(seed, policy);
        expect({ policy, seed, phase: game.phase }).toEqual({ policy, seed, phase: 'won' });
        expect(game.hull).toBeGreaterThan(0);
        expect(actions).toBeLessThan(600);
        expect(game.upgrades.drill).toBe(2);
      }
    }
  });
});
