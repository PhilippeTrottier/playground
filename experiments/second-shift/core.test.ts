import { describe, expect, it } from 'vitest';
import { act, advance, createGame, rooms, snapshot, tick } from './core.ts';
import type { Game } from './core.ts';
import { routes } from './routes.ts';

function replay(game: Game, recording = routes[game.room]!) {
  for (let frame = 0; frame < 1200 && game.phase === 'playing'; frame++) {
    for (const [at, action] of recording) if (at === frame) act(game, action);
    tick(game);
  }
}

describe('Second Shift production platforming rules', () => {
  it('completes all three rooms, nine cogs, and the final ending from recorded controls', () => {
    const game = createGame();
    act(game, 'start');
    for (let room = 0; room < rooms.length; room++) {
      replay(game);
      expect(game.phase).toBe(room === 2 ? 'won' : 'room-clear');
      expect(game.collected).toEqual([true, true, true]);
      expect(game.checkpoint).toBe(true);
      expect(game.retries).toBe(0);
      if (room < 2) expect(act(game, 'next')).toBe(true);
    }
    expect(game.totalCogs).toBe(9);
    const ending = snapshot(game);
    advance(game, 100);
    expect(snapshot(game)).toEqual(ending);
    expect(act(game, 'restart')).toBe(true);
    expect(snapshot(game)).toMatchObject({ room: 1, phase: 'ready', totalCogs: 0, retries: 0, cogs: 0 });
  });

  it('keeps the first room reachable with each jump independently 50 ms early or late', () => {
    for (const targetFrame of [84, 249, 362]) {
      for (const offset of [-6, 6]) {
        const game = createGame(); act(game, 'start');
        const route = routes[0]!.map(([at, action]) => [at === targetFrame ? at + offset : at, action] as const);
        replay(game, route);
        expect(game.phase, `jump ${targetFrame}, offset ${offset}`).toBe('room-clear');
        expect(game.retries).toBe(0);
      }
    }
  });

  it('retries a missed gap immediately and retains collected cogs', () => {
    const game = createGame(); act(game, 'start'); act(game, 'right');
    for (let i = 0; i < 900 && game.retries === 0; i++) tick(game);
    expect(game.retries).toBe(1);
    expect(game.x).toBe(1.2); expect(game.y).toBe(0);
    expect(game.collected).toEqual([true, false, false]);
    expect(game.held.right).toBe(false);
    expect(game.phase).toBe('playing');
  });

  it('returns to a reached checkpoint and resets velocity without losing cogs', () => {
    const game = createGame(); act(game, 'start');
    for (let frame = 0; frame < 220; frame++) {
      for (const [at, action] of routes[0]!) if (at === frame) act(game, action);
      tick(game);
    }
    expect(game.checkpoint).toBe(true);
    expect(act(game, 'retry')).toBe(true);
    expect(game.x).toBe(rooms[0]!.checkpoint.x);
    expect(game.y).toBe(rooms[0]!.checkpoint.y);
    expect(game.vx).toBe(0); expect(game.vy).toBe(0);
    expect(game.totalCogs).toBe(2);
    act(game, 'restart');
    expect(game.checkpoint).toBe(false); expect(game.totalCogs).toBe(0);
  });

  it('requires both all cogs and the indicated direction to clear an exit', () => {
    const game = createGame(); act(game, 'start');
    const exit = rooms[0]!.exit;
    game.x = exit.x; game.y = exit.y; game.grounded = 3;
    tick(game); expect(game.phase).toBe('playing'); expect(game.event).toBe('locked');
    game.collected = [true, true, true];
    tick(game); expect(game.phase).toBe('playing');
    act(game, 'reverse'); tick(game); expect(game.phase).toBe('room-clear');
  });

  it('blocks closed gates and opens them when the machine reverses', () => {
    const game = createGame(2); act(game, 'start');
    game.x = 8.4; game.y = .9; game.grounded = 1;
    act(game, 'right'); advance(game, .8);
    expect(game.x).toBeLessThan(8.6);
    act(game, 'reverse'); advance(game, .25);
    expect(game.x).toBeGreaterThan(9);
  });

  it('reverses moving lifts immediately and carries a standing player', () => {
    const game = createGame(1); act(game, 'start');
    game.x = 7.4; game.y = game.lifts[1]!.y; game.grounded = 1;
    advance(game, .2); const raised = game.y;
    expect(raised).toBeGreaterThan(.2);
    act(game, 'reverse'); advance(game, .1);
    expect(game.y).toBeLessThan(raised);
    expect(game.y).toBeCloseTo(game.lifts[1]!.y, 5);
    const initialDirection = game.direction;
    expect(act(game, 'reverse')).toBe(false);
    expect(game.direction).toBe(initialDirection);
  });

  it('pauses simulation and clears held movement, then safely resumes', () => {
    const game = createGame(); act(game, 'start'); act(game, 'right'); advance(game, .2);
    act(game, 'pause'); const paused = snapshot(game); const time = game.time;
    advance(game, 200); expect(snapshot(game)).toEqual(paused); expect(game.time).toBe(time);
    expect(game.held.right).toBe(false);
    expect(act(game, 'jump')).toBe(false); expect(act(game, 'reverse')).toBe(false);
    act(game, 'pause'); act(game, 'jump'); tick(game);
    expect(game.vy).toBeGreaterThan(0);
    act(game, 'jump'); advance(game, .1);
    expect(game.vy).toBeLessThan(11.8);
  });

  it('buffers a landing jump and permits a brief late jump after a ledge', () => {
    const game = createGame(); act(game, 'start');
    game.x = 3; game.y = .03; game.vy = -1; game.grounded = -1; game.coyote = 0;
    act(game, 'jump'); advance(game, .08);
    expect(game.vy).toBeGreaterThan(0);
    const late = createGame(); act(late, 'start');
    late.x = 6.25; late.grounded = -1; late.coyote = .06; late.y = -.01;
    act(late, 'jump'); tick(late); expect(late.vy).toBeGreaterThan(0);
  });

  it('runs long deterministic sessions without unstable numbers or runaway input', () => {
    const a = createGame(1), b = createGame(1);
    for (const game of [a, b]) {
      act(game, 'start');
      for (let i = 0; i < 30000; i++) {
        if (i % 300 === 0) act(game, i % 600 === 0 ? 'right' : 'left');
        if (i % 200 === 0) act(game, 'reverse');
        if (i % 97 === 0) act(game, 'jump');
        tick(game);
      }
    }
    expect(snapshot(a)).toEqual(snapshot(b));
    expect(Number.isFinite(a.x) && Number.isFinite(a.y)).toBe(true);
    expect(a.lifts.every((lift, i) => lift.y >= (rooms[1]!.platforms[i]!.lift?.low ?? lift.y) && lift.y <= (rooms[1]!.platforms[i]!.lift?.high ?? lift.y))).toBe(true);
  });
});
