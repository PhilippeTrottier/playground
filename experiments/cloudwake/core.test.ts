import { describe, expect, it } from 'vitest';
import { act, ceiling, createGame, floor, gateCount, radius, snapshot, stepSeconds, tick } from './core.ts';
import { fly } from './simulate.ts';

describe('Cloudwake production flight rules', () => {
  it('generates reproducible bounded courses with reachable transitions', () => {
    expect(createGame(731)).toEqual(createGame(731));
    expect(createGame(731).gates).not.toEqual(createGame(732).gates);
    for (let seed = 0; seed < 1000; seed++) {
      const game = createGame(seed);
      expect(game.gates).toHaveLength(gateCount);
      for (const [i, gate] of game.gates.entries()) {
        expect(gate.center - gate.half).toBeGreaterThan(floor);
        expect(gate.center + gate.half).toBeLessThan(ceiling);
        expect(Math.abs(gate.spark - gate.center) + .62).toBeLessThan(gate.half);
        if (i) expect(Math.abs(gate.center - game.gates[i - 1]!.center)).toBeLessThanOrEqual(2.6000001);
      }
    }
  });
  it('does not advance before launch, while paused, or after an outcome', () => {
    const game = createGame();
    const ready = snapshot(game); tick(game);
    expect(snapshot(game)).toEqual(ready);
    expect(act(game, 'press')).toBe(false);
    expect(act(game, 'launch')).toBe(true);
    expect(act(game, 'launch')).toBe(false);
    act(game, 'press'); tick(game);
    expect(game.altitude).toBeGreaterThan(7);
    act(game, 'pause');
    const paused = snapshot(game);
    expect(act(game, 'press')).toBe(false);
    for (let i = 0; i < 10000; i++) tick(game);
    expect(snapshot(game)).toEqual(paused);
    act(game, 'pause');
    expect(game.held).toBe(false);
    tick(game); expect(game.distance).toBeGreaterThan(paused.distance);
    const lost = fly(731, 'never'); const outcome = snapshot(lost);
    tick(lost); expect(snapshot(lost)).toEqual(outcome);
    expect(act(lost, 'launch')).toBe(false);
  });
  it('completes an entire center route and a perfect spark route', () => {
    const safe = fly(731, 'center');
    expect(safe.phase).toBe('won');
    expect(safe.cleared).toBe(12); expect(safe.hearts).toBe(3);
    expect(safe.score).toBe(1500); expect(safe.time).toBeCloseTo(31.225);
    const bonus = fly(731, 'spark');
    expect(bonus.phase).toBe('won'); expect(bonus.sparks).toBe(12);
    expect(bonus.score).toBe(2100);
    expect(bonus.gates.every((gate) => gate.collected)).toBe(true);
    const reset = createGame(bonus.seed);
    expect(reset.phase).toBe('ready'); expect(reset.score).toBe(0);
    expect(reset.gates.map((gate) => [gate.center, gate.spark])).toEqual(bonus.gates.map((gate) => [gate.center, gate.spark]));
  });
  it('allows both routes on 200 fresh seeds through actual production inputs', () => {
    for (let seed = 4000; seed < 4200; seed++) {
      for (const policy of ['center', 'spark'] as const) {
        const game = fly(seed, policy);
        expect(game.phase, `seed ${seed}, ${policy}`).toBe('won');
        expect(game.cleared).toBe(12);
      }
    }
  });
  it('makes inactivity and unbroken lift lose with a bounded recovery window', () => {
    for (const policy of ['always', 'never'] as const) {
      const game = fly(731, policy);
      expect(game.phase).toBe('lost'); expect(game.hearts).toBe(0);
      expect(game.time).toBeGreaterThan(3); expect(game.time).toBeLessThan(6);
    }
    const game = createGame(); act(game, 'launch');
    game.altitude = floor; game.velocity = -4;
    tick(game); expect(game.hearts).toBe(2);
    game.altitude = floor; game.velocity = -4;
    tick(game); expect(game.hearts).toBe(2);
    expect(game.cooldown).toBeLessThan(1.1);
  });
  it('resolves crossing altitude, hoop clipping, and spark rewards only once', () => {
    const game = createGame(); act(game, 'launch');
    const gate = game.gates[0]!;
    game.distance = gate.distance - .01;
    game.altitude = gate.spark;
    tick(game);
    expect(gate.collected).toBe(true); expect(game.score).toBe(150);
    for (let i = 0; i < 5; i++) tick(game);
    expect(game.score).toBe(150); expect(game.passed).toBe(1);
    const hit = createGame(); act(hit, 'launch');
    hit.distance = hit.gates[0]!.distance - .01;
    hit.altitude = hit.gates[0]!.center + hit.gates[0]!.half - radius + .02;
    tick(hit);
    expect(hit.hearts).toBe(2); expect(hit.score).toBe(0);
    expect(hit.gates[0]!.result).toBe('hit');
  });
  it('keeps simulation time consistent for a long uninterrupted sequence', () => {
    const game = createGame(); act(game, 'launch');
    for (let i = 0; i < 120; i++) { act(game, i % 2 ? 'press' : 'release'); tick(game); }
    expect(game.time).toBeCloseTo(120 * stepSeconds);
    expect(game.distance).toBeCloseTo(11.5);
    expect(game.altitude).toBeGreaterThan(floor);
  });
});
