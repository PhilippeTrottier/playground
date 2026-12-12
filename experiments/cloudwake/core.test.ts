import { describe, expect, it } from 'vitest';
import { act, boundaryWarning, ceiling, createGame, floor, gateCenter, gateCount, gateSpark, radius, snapshot, stepSeconds, tick } from './core.ts';
import { fly, steer } from './simulate.ts';

describe('Cloudwake production flight rules', () => {
  it('generates repeatable slaloms with varied rhythm and bounded moving openings', () => {
    expect(createGame(731)).toEqual(createGame(731));
    expect(createGame(731).gates).not.toEqual(createGame(732).gates);
    const signatures = new Set<string>();
    for (let seed = 0; seed < 1000; seed++) {
      const game = createGame(seed);
      expect(game.gates).toHaveLength(gateCount);
      signatures.add(game.gates.map(gate => gate.center.toFixed(1)).join(','));
      let climbs = 0, dives = 0, totalTravel = 0;
      for (const [i, gate] of game.gates.entries()) {
        expect(gate.center - gate.sway - gate.half).toBeGreaterThan(floor);
        expect(gate.center + gate.sway + gate.half).toBeLessThan(ceiling);
        expect(Math.abs(gate.spark) + radius).toBeLessThan(gate.half);
        if (i) {
          const previous = game.gates[i - 1]!;
          const delta = gate.center - previous.center;
          expect(Math.abs(delta)).toBeGreaterThanOrEqual(1.69);
          expect(Math.abs(delta)).toBeLessThanOrEqual(3.900001);
          expect(gate.distance - previous.distance).toBeGreaterThanOrEqual(23);
          climbs += Number(delta > 0); dives += Number(delta < 0); totalTravel += Math.abs(delta);
        }
      }
      expect(climbs).toBeGreaterThanOrEqual(6); expect(dives).toBeGreaterThanOrEqual(6);
      expect(totalTravel).toBeGreaterThan(40);
      expect(game.gates[0]!.half).toBeGreaterThan(game.gates.at(-1)!.half);
      expect(game.gates.at(-1)!.sway).toBeGreaterThan(0);
    }
    expect(signatures.size).toBe(1000);
  });
  it.each(['low', 'high'])('allows time to reverse a fast approach to the %s boundary', (edge) => {
    const game = createGame();
    act(game, 'launch');
    if (edge === 'high') act(game, 'press');
    expect(boundaryWarning(game)).toBeNull();
    while (!boundaryWarning(game) && game.time < 2) tick(game);
    expect(boundaryWarning(game)).toBe(edge);
    // React after 250 ms, then keep steering away until the turn completes.
    for (let i = 0; i < 30; i++) tick(game);
    act(game, edge === 'high' ? 'release' : 'press');
    for (let i = 0; i < 90; i++) tick(game);
    expect(game.hearts).toBe(3);
    expect(boundaryWarning(game)).toBeNull();
  });
  it('does not advance before launch, while paused, or after an outcome', () => {
    const game = createGame();
    const ready = snapshot(game); tick(game); expect(snapshot(game)).toEqual(ready);
    expect(act(game, 'press')).toBe(false);
    expect(act(game, 'launch')).toBe(true); expect(act(game, 'launch')).toBe(false);
    act(game, 'press'); tick(game); expect(game.altitude).toBeGreaterThan(7);
    expect(act(game, 'press')).toBe(false);
    act(game, 'pause'); const paused = snapshot(game);
    expect(act(game, 'press')).toBe(false);
    for (let i = 0; i < 10000; i++) tick(game);
    expect(snapshot(game)).toEqual(paused);
    act(game, 'pause'); expect(game.held).toBe(false);
    tick(game); expect(game.distance).toBeGreaterThan(paused.distance);
    const lost = fly(731, 'never'); const outcome = snapshot(lost);
    tick(lost); expect(snapshot(lost)).toEqual(outcome); expect(act(lost, 'launch')).toBe(false);
  });
  it('completes a full slalom with many required altitude changes and a rewarding edge route', () => {
    const game = createGame(731); act(game, 'launch');
    let travel = 0; let switches = 0;
    for (let i = 0; i < 8000 && game.phase === 'flying'; i++) {
      if (i % 17 === 0) {
        const held = steer(game, 'center'); switches += Number(held !== game.held);
        act(game, held ? 'press' : 'release');
      }
      const before = game.altitude; tick(game); travel += Math.abs(game.altitude - before);
    }
    expect(game.phase).toBe('won'); expect(game.cleared).toBe(gateCount); expect(game.hearts).toBe(3);
    expect(travel).toBeGreaterThan(40); expect(switches).toBeGreaterThan(50);
    expect(game.bestStreak).toBe(gateCount);
    const bonus = fly(731, 'spark');
    expect(bonus.phase).toBe('won'); expect(bonus.sparks).toBeGreaterThan(12);
    expect(bonus.score).toBeGreaterThan(game.score);
    const perfect = fly(1013, 'spark');
    expect(perfect.phase).toBe('won'); expect(perfect.hearts).toBe(3);
    expect(perfect.sparks).toBe(gateCount); expect(perfect.score).toBe(5000);
    expect(perfect.gates.every(gate => gate.collected)).toBe(true);
    const finished = snapshot(perfect); tick(perfect); expect(snapshot(perfect)).toEqual(finished);
    const reset = createGame(bonus.seed);
    expect(reset.phase).toBe('ready'); expect(reset.score).toBe(0); expect(reset.bestStreak).toBe(0);
    expect(reset.gates.map(gate => [gate.center, gate.spark])).toEqual(bonus.gates.map(gate => [gate.center, gate.spark]));
  });
  it('validates fresh courses and rejects level holding and repetitive safe policies', () => {
    let clean = 0, riskyWins = 0, lateWins = 0, centerHearts = 0, riskyHearts = 0;
    for (let seed = 4000; seed < 4200; seed++) {
      const center = fly(seed, 'center');
      expect(center.phase, `center seed ${seed}`).toBe('won');
      expect(center.cleared).toBe(gateCount); clean++;
      const edge = fly(seed, 'spark', .35);
      riskyWins += Number(edge.phase === 'won');
      centerHearts += center.hearts; riskyHearts += edge.hearts;
      lateWins += Number(fly(seed, 'late', .25).phase === 'won');
      for (const policy of ['level', 'pulse'] as const) expect(fly(seed, policy).phase, `${policy} seed ${seed}`).toBe('lost');
    }
    expect(clean).toBe(200); expect(riskyWins).toBeLessThan(70); expect(lateWins).toBeLessThan(40);
    expect(centerHearts).toBeGreaterThan(riskyHearts + 300);
  });
  it('resolves actual moving-hoop crossings, rewards, and chain resets once', () => {
    const game = createGame(); act(game, 'launch');
    const gate = game.gates[0]!;
    game.distance = gate.distance - .01; game.altitude = gateSpark(gate, game.time);
    tick(game); expect(gate.collected).toBe(true); expect(game.score).toBe(175); expect(game.streak).toBe(1);
    for (let i = 0; i < 5; i++) tick(game);
    expect(game.score).toBe(175); expect(game.passed).toBe(1);
    const moving = createGame(); act(moving, 'launch');
    moving.passed = 12; moving.time = 1.3; moving.streak = 4;
    const hoop = moving.gates[12]!;
    expect(gateCenter(hoop, .4)).not.toBeCloseTo(gateCenter(hoop, 1.5), 3);
    moving.distance = hoop.distance - .01;
    moving.altitude = gateCenter(hoop, moving.time) + hoop.half - radius + .04;
    tick(moving);
    expect(moving.hearts).toBe(2); expect(hoop.result).toBe('hit'); expect(moving.streak).toBe(0);
    moving.distance = moving.gates[13]!.distance - .01;
    moving.altitude = gateCenter(moving.gates[13]!, moving.time);
    tick(moving); expect(moving.streak).toBe(1); expect(moving.score).toBe(100);
  });
  it('makes uncontrolled flight lose, with a bounded impact recovery window', () => {
    for (const policy of ['always', 'never'] as const) {
      const game = fly(731, policy);
      expect(game.phase).toBe('lost'); expect(game.hearts).toBe(0);
      expect(game.time).toBeGreaterThan(3); expect(game.time).toBeLessThan(5);
    }
    const game = createGame(); act(game, 'launch');
    game.altitude = floor; game.velocity = -4;
    tick(game); expect(game.hearts).toBe(2);
    game.altitude = floor; game.velocity = -4;
    tick(game); expect(game.hearts).toBe(2); expect(game.cooldown).toBeLessThan(1.05);
  });
  it('keeps elapsed time consistent and accelerates the later sections', () => {
    const game = createGame(); act(game, 'launch');
    for (let i = 0; i < 120; i++) { act(game, i % 2 ? 'press' : 'release'); tick(game); }
    expect(game.time).toBeCloseTo(120 * stepSeconds);
    expect(game.distance).toBeGreaterThan(12); expect(game.distance).toBeLessThan(12.1);
    const start = snapshot(game).speed;
    game.distance = game.gates.at(-1)!.distance * .9;
    expect(snapshot(game).speed).toBeGreaterThan(start + 2);
  });
});
