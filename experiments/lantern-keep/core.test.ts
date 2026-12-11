import { describe, expect, it } from 'vitest';
import { act, createGame, enemyKinds, pads, positionAt, route, routeLength, runWave, sellValue, snapshot, stats, tick, waves } from './core.ts';
import { campaign, mixedPlan, monoPlan } from './simulate.ts';
import type { Enemy, Game, TowerKind } from './core.ts';

function enemy(id: number, distance: number, kind: Enemy['kind'] = 'shell'): Enemy {
  return { id, kind, distance, previousDistance: distance, hp: enemyKinds[kind].hp, slow: 0 };
}
function combat(kind: TowerKind): Game {
  const game = createGame();
  act(game, { type: 'build', pad: 1, kind });
  act(game, { type: 'launch' });
  game.schedule = []; game.spawned = 0;
  return game;
}
describe('Lantern Keep production rules', () => {
  it('has a continuous clamped route, including every turn', () => {
    expect(positionAt(-10)).toEqual(route[0]);
    let distance = 0;
    for (let i = 1; i < route.length; i++) {
      distance += Math.hypot(route[i]!.x - route[i - 1]!.x, route[i]!.z - route[i - 1]!.z);
      expect(positionAt(distance)).toEqual(route[i]);
    }
    expect(distance).toBe(routeLength);
    expect(positionAt(1000)).toEqual(route.at(-1));
  });
  it('enforces build costs, sites, upgrades, sell refunds, and phase boundaries', () => {
    const game = createGame();
    expect(act(game, { type: 'build', pad: -1, kind: 'ember' })).toBe(false);
    expect(act(game, { type: 'build', pad: .5, kind: 'ember' })).toBe(false);
    expect(act(game, { type: 'build', pad: 1, kind: 'prism' })).toBe(true);
    expect(act(game, { type: 'build', pad: 1, kind: 'ember' })).toBe(false);
    expect(game.coins).toBe(50);
    expect(act(game, { type: 'upgrade', pad: 1 })).toBe(true);
    const tower = game.towers[0]!;
    expect(stats(tower).range).toBe(3.5);
    expect(act(game, { type: 'upgrade', pad: 1 })).toBe(false);
    expect(sellValue(tower)).toBe(88);
    expect(act(game, { type: 'sell', pad: 1 })).toBe(true);
    expect(game.coins).toBe(88);
    act(game, { type: 'launch' });
    expect(act(game, { type: 'build', pad: 2, kind: 'ember' })).toBe(false);
    expect(act(game, { type: 'sell', pad: 1 })).toBe(false);
    expect(act(game, { type: 'launch' })).toBe(false);
  });
  it('targets the leading spirit in range and applies armor per hit', () => {
    const game = combat('ember');
    game.enemies = [enemy(10, 5), enemy(11, 7.8)];
    tick(game);
    expect(game.enemies[0]!.hp).toBe(230);
    expect(game.enemies[1]!.hp).toBe(224);
    expect(game.shots).toHaveLength(1);
  });
  it('slows with Tide and splashes nearby spirits with Prism', () => {
    const slowed = combat('tide'); slowed.enemies = [enemy(10, 7.6)];
    tick(slowed); expect(slowed.enemies[0]!.slow).toBe(1.6);
    const before = slowed.enemies[0]!.distance;
    tick(slowed);
    expect(slowed.enemies[0]!.distance - before).toBeCloseTo(.88 * .55 / 30);
    const splash = combat('prism'); splash.enemies = [enemy(10, 7), enemy(11, 7.6), enemy(12, 3)];
    tick(splash);
    expect(splash.enemies.map((e) => e.hp)).toEqual([216, 216, 230]);
  });
  it('awards each kill once even with overlapping towers', () => {
    const game = combat('ember');
    game.towers.push({ pad: 2, kind: 'ember', level: 2, cooldown: 0, hits: 0 });
    game.enemies = [{ ...enemy(10, 8), hp: 1 }];
    const coins = game.coins;
    tick(game);
    expect(game.kills).toBe(1);
    expect(game.coins).toBe(coins + 8 + waves[0]!.bonus);
    expect(game.phase).toBe('build');
    tick(game); expect(game.kills).toBe(1);
  });
  it('pause freezes all combat state and resume continues it', () => {
    const game = createGame(); act(game, { type: 'launch' });
    for (let i = 0; i < 30; i++) tick(game);
    act(game, { type: 'pause' }); const paused = JSON.stringify(game);
    for (let i = 0; i < 100; i++) tick(game);
    expect(JSON.stringify(game)).toBe(paused);
    act(game, { type: 'pause' }); tick(game);
    expect(game.time).toBeGreaterThan(1);
  });
  it('completes a losing run and restarts without retaining anything', () => {
    const game = createGame(); act(game, { type: 'launch' }); runWave(game);
    expect(game.phase).toBe('build'); expect(game.hearts).toBe(1);
    act(game, { type: 'launch' }); runWave(game);
    expect(game.phase).toBe('lost'); expect(game.hearts).toBe(0);
    expect(act(game, { type: 'pause' })).toBe(false);
    expect(createGame()).toMatchObject({ phase: 'build', hearts: 10, coins: 110, wave: 0, towers: [], enemies: [] });
  });
  it('finishes all six waves reproducibly through the same public actions', () => {
    const result = campaign(mixedPlan);
    expect(result.phase).toBe('won'); expect(result.wave).toBe(6);
    expect(result.hearts).toBeGreaterThan(0); expect(result.kills + result.leaks).toBe(125);
    expect(snapshot(campaign(mixedPlan))).toEqual(snapshot(result));
    expect(act(result, { type: 'launch' })).toBe(false);
    expect(result.towers.every((tower) => tower.pad >= 0 && tower.pad < pads.length)).toBe(true);
  });
  it('distinguishes useful placements from slow-only and peripheral plans', () => {
    expect(campaign(monoPlan('ember', [1, 3, 6, 2, 4, 5, 0, 7])).phase).toBe('won');
    expect(campaign(monoPlan('prism', [1, 3, 6, 2, 4, 5, 0, 7])).phase).toBe('won');
    expect(campaign(monoPlan('tide', [1, 3, 6, 2, 4, 5, 0, 7])).phase).toBe('lost');
    const peripheral = campaign(monoPlan('ember', [7, 0, 5, 4, 2, 6, 3, 1]));
    expect(peripheral.hearts).toBeLessThan(campaign(monoPlan('ember', [1, 3, 6, 2, 4, 5, 0, 7])).hearts);
  });
});
