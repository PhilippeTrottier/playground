import { describe, expect, it } from 'vitest';
import { act, advance, cogPosition, createGame, generateShift, snapshot, tick } from './core.ts';
import type { Difficulty } from './core.ts';
import { runShift } from './playtest.ts';
import { soundFor } from './audio.ts';

describe('Second Shift production rules', () => {
  it('finishes every floor through movement inputs and restarts the same reproducible shift', () => {
    const game = createGame();
    const result = runShift(game, true, 18000, true);
    expect(result).toMatchObject({ phase: 'won', cogs: 36, stamps: 12, retries: 0 });
    expect(result.events).toEqual(expect.arrayContaining(['jump', 'land', 'cog', 'stamp', 'reverse', 'checkpoint', 'clear']));
    const ending = snapshot(game); advance(game, 30); expect(snapshot(game)).toEqual(ending);
    act(game, 'restart'); expect(snapshot(game)).toMatchObject({ phase: 'ready', room: 1, cogs: 0, stamps: 0, seed: 1977, retries: 0 });
  });
  it.each(['standard', 'overtime'] as Difficulty[])('finishes 24 fresh %s shifts with and without reversal', (mode) => {
    for (let seed = 101; seed < 125; seed++) for (const reverse of [false, true]) {
      const game = createGame(0, seed * 7919, mode);
      const result = runShift(game, reverse, 18000);
      expect(result.phase, `seed ${game.seed}, reversal ${reverse}`).toBe('won');
      expect(result.cogs).toBe(36); expect(result.retries).toBe(0);
    }
  });
  it('gives different rewards to safe crossings and deliberate aerial jumps', () => {
    const safe = runShift(createGame(), true, 18000, false);
    const aerial = runShift(createGame(), true, 18000, true);
    expect(safe.phase).toBe('won'); expect(aerial.phase).toBe('won');
    expect(safe.stamps).toBe(0); expect(aerial.stamps).toBe(12);
    // Cargo delivery remains available without the optional precision pickups.
    expect(safe.cogs).toBe(aerial.cogs);
  });
  it('varies geometry and increases gap/landing demands in Overtime', () => {
    const course = generateShift(25), other = generateShift(26), hard = generateShift(25, 'overtime');
    expect(course).toEqual(generateShift(25)); expect(course).not.toEqual(other);
    for (const [roomIndex, room] of course.entries()) for (let i = 1; i < room.platforms.length; i++) {
      const deck = room.platforms[i]!, previous = room.platforms[i - 1]!;
      const hardDeck = hard[roomIndex]!.platforms[i]!, hardPrevious = hard[roomIndex]!.platforms[i - 1]!;
      expect(hardDeck.width).toBeLessThan(deck.width);
      expect(hardDeck.x - hardPrevious.x - hardPrevious.width).toBeGreaterThan(deck.x - previous.x - previous.width);
    }
  });
  it('does not let holding right replace jumping and retains collected cargo after a fall', () => {
    const game = createGame(); act(game, 'start'); act(game, 'right');
    for (let i = 0; i < 900 && game.retries === 0; i++) tick(game);
    expect(game.retries).toBe(1); expect(game.totalCogs).toBe(1);
    expect(game.x).toBe(1.2); expect(game.held.right).toBe(false);
    expect(game.events.map((event) => event.type)).toEqual(expect.arrayContaining(['fall', 'retry']));
  });
  it('admits a fully collected exit in either machinery direction, with no hidden wall', () => {
    for (const direction of [1, -1] as const) {
      const game = createGame(); act(game, 'start'); const room = game.course[0]!;
      game.x = room.exit.x - .8; game.y = room.exit.y; game.grounded = room.platforms.length - 1;
      game.direction = direction; game.collected.fill(true); act(game, 'right'); advance(game, .4);
      expect(game.phase).toBe('room-clear');
    }
  });
  it('still requires missing cargo at the door and explains what remains', () => {
    const game = createGame(); act(game, 'start'); const room = game.course[0]!;
    game.x = room.exit.x; game.y = room.exit.y; game.grounded = room.platforms.length - 1;
    tick(game); expect(game.phase).toBe('playing'); expect(game.message).toContain('cogs still');
  });
  it('moves a lift, rider, and its cog together and reverses travel without teleporting', () => {
    const game = createGame(2); act(game, 'start'); const room = game.course[2]!;
    const index = room.platforms.findIndex((platform) => platform.lift);
    expect(index).toBeGreaterThan(-1); const platform = room.platforms[index]!;
    game.x = platform.x + .5; game.y = game.lifts[index]!.y; game.grounded = index;
    const cog = room.cogs.find((point) => point.platform === index)!;
    const offset = cogPosition(game, cog).y - game.y;
    advance(game, .3); const raised = game.y;
    act(game, 'reverse'); advance(game, .1);
    expect(game.y).toBeLessThan(raised); expect(game.y).toBeCloseTo(game.lifts[index]!.y, 5);
    expect(cogPosition(game, cog).y - game.y).toBeCloseTo(offset, 5);
    expect(Math.abs(game.y - game.previousY)).toBeLessThan(.02);
    expect(act(game, 'reverse')).toBe(false);
  });
  it('returns to a visible fixed checkpoint with its cargo intact', () => {
    const game = createGame(2); act(game, 'start'); const room = game.course[2]!;
    game.x = room.checkpoint.x; game.y = room.checkpoint.y; game.grounded = room.checkpoint.platform;
    tick(game); expect(game.checkpoint).toBe(true);
    const cargo = game.totalCogs; act(game, 'retry');
    expect(game.x).toBe(room.checkpoint.x); expect(game.y).toBe(room.checkpoint.y);
    expect(game.vx).toBe(0); expect(game.totalCogs).toBe(cargo);
  });
  it('pauses time and clears input; supports buffered and late jumps', () => {
    const game = createGame(); act(game, 'start'); act(game, 'right'); advance(game, .2);
    act(game, 'pause'); const paused = snapshot(game); advance(game, 20); expect(snapshot(game)).toEqual(paused);
    expect(game.held.right).toBe(false); expect(act(game, 'jump')).toBe(false);
    act(game, 'pause'); game.x = 3; game.y = .03; game.vy = -1; game.grounded = -1; game.coyote = 0;
    act(game, 'jump'); advance(game, .08); expect(game.vy).toBeGreaterThan(0);
    game.grounded = -1; game.coyote = .06; game.y = -.01; act(game, 'jump'); tick(game); expect(game.vy).toBeGreaterThan(0);
  });
  it('maps all core action and outcome events to bounded, audible synth plans', () => {
    for (const type of ['start', 'step', 'jump', 'land', 'reverse', 'cog', 'stamp', 'checkpoint', 'fall', 'retry', 'locked', 'clear']) {
      const notes = soundFor(type); expect(notes.length, type).toBeGreaterThan(0);
      for (const note of notes) { expect(note.hz).toBeGreaterThan(50); expect(note.hz).toBeLessThan(2000); expect(note.volume).toBeLessThanOrEqual(.1); expect(note.seconds).toBeLessThanOrEqual(.3); }
    }
    expect(soundFor('pause')).toEqual([]);
  });
});
