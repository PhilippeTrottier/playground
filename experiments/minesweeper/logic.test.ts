import { describe, expect, it } from 'vitest';
import { act, createGame, difficulties, readSettings, startSession, visibleCells } from './core.ts';
import type { Game } from './core.ts';
import { compareNumbers } from './feedback.ts';
import { simulate } from './simulation.ts';

function minePositions(game: Game) {
  return game.cells.flatMap((cell, i) => cell.mine ? [i] : []);
}

describe('no-guess boards', () => {
  it('preserves old shared boards and replaces a forced guess only on request', () => {
    const classic = startSession(readSettings('?seed=35&open=40'));
    expect(minePositions(classic)).toEqual([6, 15, 24, 36, 45, 54, 55, 63, 71, 79]);
    expect(startSession(readSettings('?seed=35&open=40&mode=unknown'))).toEqual(classic);
    const settings = readSettings('?seed=35&open=40&mode=logic');
    const screened = startSession(settings);
    expect(minePositions(screened)).toEqual([0, 5, 11, 13, 16, 23, 33, 51, 72, 79]);
    expect(startSession(settings)).toEqual(screened);
    expect(act(screened, { type: 'reveal', index: 13 }).status).toBe('lost');
    expect(act(classic, { type: 'reveal', index: 13 }).status).toBe('playing');
  });

  it('ignores pre-opening flags in layout selection but preserves them on the field', () => {
    const fresh = createGame('hillside', 192, true);
    const flag = { type: 'flag', index: 17 } as const;
    const open = { type: 'reveal', index: 0 } as const;
    const marked = act(fresh, flag);
    expect(act(marked, { type: 'reveal', index: 17 })).toBe(marked);
    const game = act(marked, open);
    expect(game.cells[17]?.flagged).toBe(true);
    expect(minePositions(game)).toEqual(minePositions(act(fresh, open)));
    expect(act(act(game, flag), { type: 'reveal', index: 17 }).status).not.toBe('lost');
    expect(fresh.status).toBe('ready');
  });

  for (const difficulty of ['meadow', 'hillside', 'mountain'] as const) {
    it(`has a verified seed-zero fallback for every ${difficulty} opening`, () => {
      const { width, height, mines } = difficulties[difficulty];
      const empty = createGame(difficulty, 0, true);
      for (let index = 0; index < width * height; index++) {
        const game = act(empty, { type: 'reveal', index });
        expect(game.status).toBe('playing');
        expect(game.cells[index]?.adjacent).toBe(0);
        expect(minePositions(game)).toHaveLength(mines);
        expect(game.cells.filter((c) => !c.revealed && !c.mine).length).toBeGreaterThanOrEqual(mines);
      }
    }, 15_000);

    it(`independently clears ${difficulty} using only visible clues and the global total`, () => {
      let compared = 0;
      for (const seed of [0, 1, 2, 10, 35, 42, 4_294_967_295]) {
        const { game, guesses, deductions } = simulate(difficulty, seed, true);
        expect(guesses).toBe(0);
        expect(game.status).toBe('won');
        compared += deductions;
      }
      expect(compared).toBeGreaterThan(0);
    });
  }
});

describe('comparing clues', () => {
  it('identifies a shared pair and the extra square without exposing covered tiles', () => {
    const game = startSession(readSettings('?seed=35&mode=logic&open=40'));
    const result = compareNumbers(visibleCells(game), 9, [20, 21]);
    expect(result.message).toBe('A needs 1 of 2 · B needs 2 of 3 · 2 shared');
    expect(result.marks).toEqual(new Map([
      [20, 'A'], [21, 'B'], [11, 'both'], [12, 'both'], [13, 'only B'],
    ]));
    const flagged = act(game, { type: 'flag', index: 13 });
    expect(compareNumbers(visibleCells(flagged), 9, [21, 20]).message)
      .toBe('A needs 1 of 2 · B needs 1 of 2 · 2 shared');
    expect(game.moves).toBe(1);
  });

  it('counts visible flags as assumptions and reports a local contradiction', () => {
    const view = ['covered', 'flag', 'flag', 0, 1, 0] as const;
    expect(compareNumbers([...view], 3, [4]).message).toContain('check flags');
    expect(compareNumbers([...view], 3, []).marks.size).toBe(0);
  });
});
