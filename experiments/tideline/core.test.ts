import { beforeAll, describe, expect, it } from 'vitest';
import { act, createGame, duration, initializePhysics, Run, sentries, snapshot } from './core.ts';
import { recover } from './simulate.ts';

beforeAll(initializePhysics);
describe('Tideline production recovery rules and Rapier collisions', () => {
  it('starts, pauses without time passing, resumes, and repeats a shift', () => {
    const run = new Run();
    try {
      const ready = snapshot(run.game); run.step({ x: 1, z: 1 }); expect(snapshot(run.game)).toEqual(ready);
      expect(act(run.game, 'start')).toBe(true); expect(act(run.game, 'start')).toBe(false);
      for (let i = 0; i < 30; i++) run.step({ x: 1, z: 0 });
      expect(run.game.x).toBeGreaterThan(1.8);
      act(run.game, 'pause'); const paused = snapshot(run.game);
      for (let i = 0; i < 10000; i++) run.step({ x: 1, z: 0 });
      expect(snapshot(run.game)).toEqual(paused);
      act(run.game, 'pause'); run.step(); expect(run.game.time).toBeGreaterThan(paused.time);
      expect(createGame(run.game.seed)).toEqual(createGame());
    } finally { run.dispose(); }
  });
  it('normalizes diagonal steering and sanitizes invalid input', () => {
    const a = new Run(); const b = new Run();
    try {
      act(a.game, 'start'); act(b.game, 'start');
      for (let i = 0; i < 30; i++) { a.step({ x: 1, z: 0 }); b.step({ x: 1, z: 1 }); }
      expect(Math.hypot(b.game.x, b.game.z - 8)).toBeCloseTo(a.game.x, 3);
      a.step({ x: NaN, z: Infinity }); expect(Number.isFinite(a.game.x)).toBe(true);
    } finally { a.dispose(); b.dispose(); }
  });
  it('blocks solid containers and platform boundaries using the actual engine', () => {
    const run = new Run();
    try {
      act(run.game, 'start');
      for (let i = 0; i < 50; i++) run.step({ x: -1, z: 0 });
      for (let i = 0; i < 160; i++) run.step({ x: 0, z: -1 });
      expect(run.game.x).toBeLessThan(-2.5); expect(run.game.z).toBeGreaterThan(3.4);
      for (let i = 0; i < 300; i++) run.step({ x: -1, z: 0, boost: true });
      expect(run.game.x).toBeGreaterThan(-11.6); expect(run.game.x).toBeLessThan(-11.2);
    } finally { run.dispose(); }
  });
  it('recharges boost and prevents unlimited speed or boosting while paused', () => {
    const run = new Run();
    try {
      act(run.game, 'start'); run.step({ x: 1, z: 0, boost: true });
      expect(run.game.boost).toBeCloseTo(.32); expect(run.game.recharge).toBeCloseTo(2.3);
      for (let i = 0; i < 30; i++) run.step({ x: 1, z: 0, boost: true });
      expect(run.game.boost).toBe(0); expect(run.game.recharge).toBeGreaterThan(1.7);
      act(run.game, 'pause'); const paused = snapshot(run.game); run.step({ x: 1, z: 0, boost: true });
      expect(snapshot(run.game)).toEqual(paused);
    } finally { run.dispose(); }
  });
  it('ends an idle run at the tide deadline and never advances an outcome', () => {
    const run = new Run();
    try {
      act(run.game, 'start'); for (let i = 0; i < 4000; i++) run.step();
      expect(run.game.phase).toBe('lost'); expect(run.game.time).toBeCloseTo(duration, 1);
      expect(run.game.count).toBe(0); const lost = snapshot(run.game);
      run.step({ x: 0, z: -1 }); expect(snapshot(run.game)).toEqual(lost);
    } finally { run.dispose(); }
  });
  it('completes both an early extraction and an all-core route with real steering', () => {
    for (const policy of ['short', 'full'] as const) {
      const game = recover(431, policy);
      expect(game.phase, `${policy}: ${JSON.stringify(snapshot(game))}`).toBe('won');
      expect(game.count).toBe(policy === 'short' ? 3 : 5);
      expect(game.time).toBeLessThan(60); expect(game.score).toBeGreaterThan(700);
      expect(game.cores.filter((core) => core.collected)).toHaveLength(game.count);
    }
  });
  it('has reproducible patrols and meaningful seed variation', () => {
    expect(sentries(12, 431)).toEqual(sentries(12, 431));
    expect(sentries(12, 432)).not.toEqual(sentries(12, 431));
    expect(recover(431)).toEqual(recover(431));
  });
  it('resolves a complete hull-loss scenario and fresh retries', () => {
    const lost = recover(7000, 'reckless');
    expect(lost.phase).toBe('lost'); expect(lost.hull).toBe(0);
    expect(lost.time).toBeLessThan(duration); expect(lost.score).toBe(0);
    const retry = new Run(lost.seed);
    try { expect(snapshot(retry.game)).toEqual(snapshot(createGame(7000))); }
    finally { retry.dispose(); }
  });
  it('keeps early extraction reachable across reserved patrol seeds', () => {
    for (let seed = 9100; seed < 9130; seed++) {
      const game = recover(seed, 'short');
      expect(game.phase, `shift ${seed}`).toBe('won'); expect(game.count).toBe(3);
    }
  });
});
