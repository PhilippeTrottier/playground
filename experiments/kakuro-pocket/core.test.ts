import { describe, expect, it } from 'vitest';
import { act, cellRuns, combinations, conflicts, createGame, isComplete, matchingCombinations, runProblem, snapshot, solve } from './core.ts';
import { puzzles } from './puzzles.ts';

describe('Kakuro pocket production rules', () => {
  it('validates all six clue networks and proves a unique solution for each', () => {
    expect(puzzles).toHaveLength(6);
    expect(puzzles.map((puzzle) => puzzle.solution.filter(Boolean).length)).toEqual([4, 9, 12, 12, 12, 19]);
    for (const puzzle of puzzles) {
      expect(puzzle.solution).toHaveLength(puzzle.width * puzzle.height);
      for (const run of puzzle.runs) {
        expect(run.cells.length).toBeGreaterThanOrEqual(2);
        expect(run.cells.length).toBeLessThanOrEqual(9);
        expect(puzzle.solution[run.clue]).toBe(0);
        const digits = run.cells.map((cell) => puzzle.solution[cell]!);
        expect(digits.every((digit) => Number.isInteger(digit) && digit >= 1 && digit <= 9)).toBe(true);
        expect(new Set(digits).size).toBe(digits.length);
        expect(digits.reduce((sum, digit) => sum + digit, 0)).toBe(run.target);
        expect(runProblem(run, puzzle.solution)).toBe(null);
      }
      for (const [cell, digit] of puzzle.solution.entries()) {
        if (digit) expect(cellRuns(puzzle, cell).map((run) => run.direction).sort()).toEqual(['across', 'down']);
      }
      const before = JSON.stringify(puzzle);
      expect(solve(puzzle)).toEqual([puzzle.solution]);
      // Replace every answer digit with a dummy: the solver still gets the same answer from clues.
      expect(solve({ ...puzzle, solution: puzzle.solution.map((digit) => digit ? 1 : 0) })).toEqual([puzzle.solution]);
      expect(JSON.stringify(puzzle)).toBe(before);
    }
  });

  it('completes every page through the same actions as the UI, then undoes and restarts', () => {
    for (const puzzle of puzzles) {
      let game = createGame(puzzle);
      const blank = JSON.stringify(game);
      expect(isComplete(puzzle, game)).toBe(false);
      const answers = solve(puzzle, [], 1)[0]!;
      for (const [cell, digit] of answers.entries()) {
        if (!digit) continue;
        game = act(puzzle, game, { type: 'select', cell });
        game = act(puzzle, game, { type: 'digit', digit });
        expect(conflicts(puzzle, game.values).size).toBe(0);
      }
      expect(isComplete(puzzle, game), snapshot(puzzle, game)).toBe(true);
      expect(act(puzzle, game, { type: 'digit', digit: 9 })).toBe(game);
      expect(act(puzzle, game, { type: 'erase' })).toBe(game);
      expect(act(puzzle, game, { type: 'reveal' })).toBe(game);
      const undone = act(puzzle, game, { type: 'undo' });
      expect(isComplete(puzzle, undone)).toBe(false);
      expect(undone.values.filter(Boolean)).toHaveLength(answers.filter(Boolean).length - 1);
      const reset = act(puzzle, game, { type: 'restart' });
      expect(reset.values.every((digit) => digit === 0)).toBe(true);
      expect(reset.notes.every((mask) => mask === 0)).toBe(true);
      expect(reset.history).toEqual([]);
      expect(reset.reveals).toBe(0);
      expect(reset.selected).toBe(createGame(puzzle).selected);
      expect(JSON.stringify(createGame(puzzle))).toBe(blank);
    }
  });

  it('handles candidate toggles, ink replacement, erasure, and immutable undo', () => {
    const puzzle = puzzles[1]!;
    let game = createGame(puzzle);
    const cell = game.selected;
    game = act(puzzle, game, { type: 'pencil' });
    game = act(puzzle, game, { type: 'digit', digit: 1 });
    game = act(puzzle, game, { type: 'digit', digit: 9 });
    expect(game.notes[cell]).toBe((1 << 1) | (1 << 9));
    game = act(puzzle, game, { type: 'digit', digit: 1 });
    expect(game.notes[cell]).toBe(1 << 9);
    game = act(puzzle, game, { type: 'pencil' });
    const before = game;
    game = act(puzzle, game, { type: 'digit', digit: 6 });
    expect(game.values[cell]).toBe(6);
    expect(game.notes[cell]).toBe(0);
    expect(before.values[cell]).toBe(0);
    expect(before.notes[cell]).toBe(1 << 9);
    game = act(puzzle, game, { type: 'undo' });
    expect(game.values).toEqual(before.values);
    expect(game.notes).toEqual(before.notes);
    game = act(puzzle, game, { type: 'erase' });
    expect(game.notes[cell]).toBe(0);
    game = act(puzzle, game, { type: 'undo' });
    expect(game.notes[cell]).toBe(1 << 9);
    game = act(puzzle, game, { type: 'digit', digit: 6 });
    game = act(puzzle, game, { type: 'pencil' });
    const unchanged = act(puzzle, game, { type: 'digit', digit: 3 });
    expect(unchanged.values).toBe(game.values);
    expect(unchanged.notes).toBe(game.notes);
    expect(unchanged.notice).toContain('Erase');
  });

  it('finds repeated, excessive, impossible, and incorrect completed sums without consulting answers', () => {
    const puzzle = puzzles[0]!;
    const across = puzzle.runs[0]!;
    const values = [...createGame(puzzle).values];
    values[across.cells[0]!] = 2;
    expect(runProblem(across, values)).toBe(null);
    values[across.cells[1]!] = 2;
    expect(runProblem(across, values)).toContain('repeated');
    values[across.cells[1]!] = 3;
    expect(runProblem(across, values)).toContain('exceed');
    const run = { ...across, target: 4 };
    values[across.cells[0]!] = 2;
    values[across.cells[1]!] = 0;
    expect(runProblem(run, values)).toContain('cannot finish');
    values[across.cells[0]!] = 1;
    values[across.cells[1]!] = 2;
    expect(runProblem(run, values)).toContain('add to 3');
    values[across.cells[0]!] = 2;
    values[across.cells[1]!] = 1;
    expect(solve(puzzle, values)).toEqual([]);
  });

  it('reveals the selected answer, records help through undo, and can finish a full page', () => {
    const puzzle = puzzles[3]!;
    let game = createGame(puzzle);
    const first = game.selected;
    game = act(puzzle, game, { type: 'digit', digit: 9 });
    const wrong = game;
    game = act(puzzle, game, { type: 'reveal' });
    expect(game.values[first]).toBe(puzzle.solution[first]);
    expect(game.reveals).toBe(1);
    expect(game.notice).toContain(`is ${puzzle.solution[first]}`);
    game = act(puzzle, game, { type: 'undo' });
    expect(game.values).toEqual(wrong.values);
    expect(game.reveals).toBe(1);
    for (const [cell, digit] of puzzle.solution.entries()) {
      if (!digit) continue;
      game = act(puzzle, game, { type: 'select', cell });
      game = act(puzzle, game, { type: 'reveal' });
    }
    expect(isComplete(puzzle, game)).toBe(true);
    expect(game.reveals).toBe(13);
    expect(act(puzzle, game, { type: 'restart' }).reveals).toBe(0);
  });

  it('moves through blocks without wrapping rows and rejects invalid actions', () => {
    const puzzle = puzzles[5]!;
    let game = createGame(puzzle);
    for (const cell of [-1, 0, 999, 1.5, Number.NaN]) expect(act(puzzle, game, { type: 'select', cell })).toBe(game);
    for (const digit of [-1, 0, 10, 1.2, Number.NaN]) expect(act(puzzle, game, { type: 'digit', digit })).toBe(game);
    expect(act(puzzle, game, { type: 'undo' })).toBe(game);
    expect(act(puzzle, game, { type: 'erase' })).toBe(game);
    game = act(puzzle, game, { type: 'select', cell: 13 });
    expect(act(puzzle, game, { type: 'move', dx: 0, dy: 1 }).selected).toBe(25);
    game = act(puzzle, game, { type: 'select', cell: 17 });
    expect(act(puzzle, game, { type: 'move', dx: 1, dy: 0 })).toBe(game);
    expect(act(puzzle, game, { type: 'move', dx: 1, dy: 1 })).toBe(game);
    expect(act(puzzle, game, { type: 'move', dx: 0, dy: 1 }).direction).toBe('down');
  });

  it('enumerates exact distinct-digit combinations and rejects malformed solver entries', () => {
    expect(combinations(2, 3)).toEqual([[1, 2]]);
    expect(combinations(2, 17)).toEqual([[8, 9]]);
    expect(combinations(2, 18)).toEqual([]);
    expect(combinations(9, 45)).toEqual([[1, 2, 3, 4, 5, 6, 7, 8, 9]]);
    expect(combinations(10, 45)).toEqual([]);
    const puzzle = puzzles[0]!;
    const values = [...createGame(puzzle).values];
    values[4] = 2;
    expect(matchingCombinations(puzzle.runs[0]!, values)).toEqual([[1, 2]]);
    values[0] = 1;
    expect(solve(puzzle, values)).toEqual([]);
    expect(solve(puzzle, [Number.NaN])).toEqual([]);
    expect(solve(puzzle, [], 0)).toEqual([]);
  });
});
