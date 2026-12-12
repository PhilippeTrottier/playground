import { describe, expect, it } from 'vitest';
import {
  act,
  advance,
  createGame,
  difficulties,
  neighbors,
  readSettings,
  snapshot,
  startSession,
  visibleCells,
} from './core.ts';
import type { Difficulty } from './core.ts';
import { simulate } from './simulation.ts';

describe('Minesweeper production rules', () => {
  it('has deterministic safe openings and exact mine/neighbor counts at every difficulty', () => {
    for (const difficulty of Object.keys(difficulties) as Difficulty[])
      for (const seed of [0, 1, 42, 2026, 4_294_967_295]) {
        for (const opening of [0, 40]) {
          const game = act(createGame(difficulty, seed), { type: 'reveal', index: opening });
          expect(game.cells.filter((cell) => cell.mine)).toHaveLength(game.mines);
          expect(game.cells[opening]?.adjacent).toBe(0);
          expect(game.cells[opening]?.revealed).toBe(true);
          expect(game.cells).toEqual(
            act(createGame(difficulty, seed), { type: 'reveal', index: opening }).cells,
          );
          game.cells.forEach((cell, index) =>
            expect(cell.adjacent).toBe(
              neighbors(index, game.width, game.height).filter((other) => game.cells[other]?.mine)
                .length,
            ),
          );
        }
      }
  });
  it('does not mutate previous states or generate mines before a safe unflagged reveal', () => {
    const game = createGame('meadow', 42);
    const flagged = act(game, { type: 'flag', index: 40 });
    expect(game.cells[40]?.flagged).toBe(false);
    expect(flagged.status).toBe('ready');
    expect(act(flagged, { type: 'reveal', index: 40 })).toBe(flagged);
    expect(act(game, { type: 'reveal', index: -1 })).toBe(game);
    expect(act(game, { type: 'reveal', index: 1.5 })).toBe(game);
    expect(advance(game, 500)).toBe(game);
  });
  it('completes an oracle rule-check win, freezes time and inputs, and restarts', () => {
    let game = act(createGame('meadow', 321), { type: 'reveal', index: 40 });
    game = advance(game, 4_000);
    for (let index = 0; index < game.cells.length; index++)
      if (!game.cells[index]?.mine) game = act(game, { type: 'reveal', index });
    expect(game.status).toBe('won');
    expect(game.cells.filter((cell) => cell.flagged)).toHaveLength(10);
    expect(advance(game, 50)).toBe(game);
    expect(act(game, { type: 'flag', index: 0 })).toBe(game);
    expect(createGame('meadow', 321).status).toBe('ready');
  });
  it('loses on a mine and reveals wrong flags without exposing mines during play', () => {
    let game = act(createGame('meadow', 21), { type: 'reveal', index: 40 });
    expect(visibleCells(game)).not.toContain('mine');
    const wrong = game.cells.findIndex((cell) => !cell.mine && !cell.revealed);
    const mine = game.cells.findIndex((cell) => cell.mine);
    game = act(game, { type: 'flag', index: wrong });
    game = act(game, { type: 'reveal', index: mine });
    expect(game.status).toBe('lost');
    expect(game.exploded).toBe(mine);
    expect(visibleCells(game)[wrong]).toBe('wrong-flag');
    expect(snapshot(game)).toContain('*');
  });
  it('chords only when flag counts match and can lose when those flags are wrong', () => {
    let game = act(createGame('hillside', 99), { type: 'reveal', index: 136 });
    const target = game.cells.findIndex(
      (cell, index) =>
        cell.revealed &&
        cell.adjacent > 0 &&
        neighbors(index, game.width, game.height).filter(
          (i) => !game.cells[i]?.revealed && !game.cells[i]?.mine,
        ).length >= cell.adjacent,
    );
    expect(target).toBeGreaterThanOrEqual(0);
    expect(act(game, { type: 'chord', index: target })).toBe(game);
    const count = game.cells[target]?.adjacent ?? 0;
    const wrong = neighbors(target, game.width, game.height)
      .filter((i) => !game.cells[i]?.revealed && !game.cells[i]?.mine)
      .slice(0, count);
    for (const index of wrong) game = act(game, { type: 'flag', index });
    game = act(game, { type: 'chord', index: target });
    expect(game.status).toBe('lost');
  });
  it('chords correctly flagged neighbors and respects the flag budget', () => {
    let game = act(createGame('hillside', 99), { type: 'reveal', index: 136 });
    const target = game.cells.findIndex(
      (cell, index) =>
        cell.revealed &&
        cell.adjacent > 0 &&
        neighbors(index, game.width, game.height).some(
          (i) => !game.cells[i]?.revealed && !game.cells[i]?.mine,
        ),
    );
    for (const index of neighbors(target, game.width, game.height))
      if (game.cells[index]?.mine) game = act(game, { type: 'flag', index });
    const result = act(game, { type: 'chord', index: target });
    expect(result.status).not.toBe('lost');
    expect(result.cells.filter((cell) => cell.revealed).length).toBeGreaterThan(
      game.cells.filter((cell) => cell.revealed).length,
    );
    let fresh = createGame('meadow', 1);
    for (let index = 0; index < 20; index++) fresh = act(fresh, { type: 'flag', index });
    expect(fresh.cells.filter((cell) => cell.flagged)).toHaveLength(10);
  });
  it('replays shared openings and validates malformed query state', () => {
    const settings = readSettings('?level=mountain&seed=184&open=40');
    expect(startSession(settings).cells).toEqual(
      act(createGame('mountain', 184), { type: 'reveal', index: 40 }).cells,
    );
    expect(readSettings('?level=bad&seed=-1&open=99999')).toEqual({
      difficulty: 'meadow',
      noGuess: false,
      seed: 38239,
      opening: null,
    });
  });
});

describe('headless play using visible information only', () => {
  it('finishes reproducible sessions over varied seeds without getting stuck', () => {
    let wins = 0,
      losses = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { game, trace } = simulate('meadow', seed);
      expect(['won', 'lost']).toContain(game.status);
      expect(trace.length).toBeLessThan(game.cells.length * 3);
      if (game.status === 'won') wins++;
      else losses++;
      if (seed <= 5) expect(simulate('meadow', seed).trace).toEqual(trace);
    }
    expect(wins).toBeGreaterThan(0);
    expect(losses).toBeGreaterThan(0);
  });
});
