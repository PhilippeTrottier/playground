import { describe, expect, it } from 'vitest';
import { act, createGame, enemyHealth, enemyKinds, pads, positionAt, route, routeLength, runWave, sellValue, snapshot, stats, tick, waves } from './core.ts';
import { campaign, midnightPlan, mixedPlan, monoPlan } from './simulate.ts';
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
  it('returns immutable impact evidence even when the last kill clears the wave', () => {
    const game = combat('prism');
    game.enemies = [{ ...enemy(20, 7.8, 'wisp'), hp: 1 }, { ...enemy(21, 7.9, 'wisp'), hp: 2 }];
    const events = tick(game);
    expect(game.phase).toBe('build');
    expect(game.shots).toHaveLength(0);
    expect(events).toHaveLength(1);
    const event = events[0]!;
    expect(event.type).toBe('shot');
    if (event.type !== 'shot') throw new Error('Missing shot');
    expect(event.shot.impacts.map((hit) => hit.lethal)).toEqual([true, true]);
    expect(event.shot.impacts.map((hit) => hit.id)).toEqual([20, 21]);
    expect(event.shot.age).toBe(0);
    expect(game.kills).toBe(2);
  });
  it('changes target priority during play and pause without moving or spending', () => {
    const game = combat('ember');
    game.enemies = [enemy(10, 7.8, 'wisp'), enemy(11, 5, 'shell')];
    const coins = game.coins;
    expect(act(game, { type: 'target', pad: 1, priority: 'strong' })).toBe(true);
    tick(game);
    expect(game.enemies.map((spirit) => spirit.hp)).toEqual([27, 224]);
    act(game, { type: 'pause' });
    const time = game.time;
    expect(act(game, { type: 'target', pad: 1, priority: 'first' })).toBe(true);
    expect(act(game, { type: 'target', pad: 1, priority: 'first' })).toBe(false);
    expect(game.time).toBe(time); expect(game.coins).toBe(coins);
    expect(act(game, { type: 'target', pad: 7, priority: 'strong' })).toBe(false);
  });
  it('keeps Midnight constraints in production spawning and reset', () => {
    const game = createGame('midnight');
    expect(game.coins).toBe(90);
    expect(enemyHealth(game, 'shell')).toBe(288);
    act(game, { type: 'launch' });
    for (let i = 0; i < 13; i++) tick(game);
    expect(game.enemies[0]!.hp).toBe(34);
    expect(createGame().coins).toBe(110);
    expect(campaign(midnightPlan, 'midnight').phase).toBe('won');
    expect(campaign(midnightPlan, 'midnight').hearts).toBeLessThan(campaign(midnightPlan).hearts);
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
