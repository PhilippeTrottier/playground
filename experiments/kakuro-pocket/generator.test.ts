import { describe, expect, it } from 'vitest';
import { act, cellRuns, createGame, isComplete, makePuzzle, runProblem, solve } from './core.ts';
import { analyzeLogic, candidate, countSolutions, generatePage, meetsDifficulty } from './generator.ts';
import type { Difficulty, GeneratedPage } from './generator.ts';
import { parseRequest } from './session.ts';

function canonicalShape(page: GeneratedPage): string {
  const { puzzle } = page;
  let rows = Array.from({ length: puzzle.height - 1 }, (_, y) =>
    Array.from({ length: puzzle.width - 1 }, (_, x) => puzzle.solution[(y + 1) * puzzle.width + x + 1] ? '1' : '0'));
  const views: string[] = [];
  for (let turn = 0; turn < 4; turn++) {
    views.push(rows.map((row) => row.join('')).join('/'), rows.map((row) => row.toReversed().join('')).join('/'));
    rows = rows[0]!.map((_, x) => rows.map((row) => row[x]!).toReversed());
  }
  return views.sort()[0]!;
}

describe('screened Kakuro replays', () => {
  it('uses only clues for logical grading and rejects ambiguous or search-only pages', () => {
    const ambiguous = makePuzzle('ambiguous', '', [[1, 2], [2, 1]]);
    expect(countSolutions(ambiguous)).toBe(2);
    expect(analyzeLogic(ambiguous).solved).toBe(false);
    const searchOnly = candidate(73427, 123);
    expect(countSolutions(searchOnly)).toBe(1);
    expect(analyzeLogic(searchOnly).solved).toBe(false);
    for (const level of ['gentle', 'steady', 'tricky'] satisfies Difficulty[]) expect(meetsDifficulty(analyzeLogic(searchOnly), level)).toBe(false);
    const page = generatePage(711887, 'tricky');
    const concealed = { ...page.puzzle, solution: page.puzzle.solution.map((digit) => digit ? 1 : 0) };
    expect(analyzeLogic(concealed)).toEqual(page.logic);
    expect(countSolutions(concealed)).toBe(1);
    // Independent entry-based search, rather than the positional grader, agrees.
    expect(solve(concealed)).toEqual([page.puzzle.solution]);
    expect(() => generatePage(1, 'tricky', 0)).toThrow('No page passed');
  });

  it('reproduces seed requests and validates URL input without swallowing unrelated parameters', () => {
    expect(generatePage(12773, 'steady')).toEqual(generatePage(12773, 'steady'));
    expect(parseRequest('?seed=4294967295&level=tricky&other=kept', 12)).toEqual({ seed: 4294967295, difficulty: 'tricky', size: 'pocket', key: 'tricky/4294967295' });
    expect(parseRequest('?seed=0&level=steady', 12).seed).toBe(0);
    for (const query of ['?seed=-1', '?seed=1.2', '?seed=1e3', '?seed=4294967296', '?seed=no&level=unknown']) {
      expect(parseRequest(query, 12)).toEqual({ seed: 12, difficulty: 'gentle', size: 'pocket', key: 'gentle/12' });
    }
  });

  it('preserves Pocket bookmarks and separates the same seed on a large page', () => {
    expect(parseRequest('?size=large&seed=9&level=tricky', 12)).toEqual({ seed: 9, difficulty: 'tricky', size: 'large', key: 'large/tricky/9' });
    expect(parseRequest('?size=huge&seed=9&level=tricky', 12)).toEqual(parseRequest('?seed=9&level=tricky', 12));
    expect(generatePage(9, 'gentle').puzzle.solution.join('')).toBe('000000007900857009800869009700');
    expect(generatePage(9, 'steady').puzzle.solution.join('')).toBe('000000024000031520003147000012');
    expect(generatePage(9, 'tricky').puzzle.solution.join('')).toBe('0000000079000002890000057900007469000058790000768');
    expect(generatePage(9, 'tricky', undefined, 'large')).toEqual(generatePage(9, 'tricky', undefined, 'large'));
    expect(() => generatePage(9, 'steady', 0, 'large')).toThrow('No page passed');
  });

  it('builds single connected 9×9 pages with the same clue-only difficulty bands', () => {
    for (const difficulty of ['gentle', 'steady', 'tricky'] satisfies Difficulty[]) {
      const pages = Array.from({ length: 12 }, (_, index) => generatePage(0xa1290 + index * 104729, difficulty, undefined, 'large'));
      expect(new Set(pages.map(canonicalShape)).size).toBeGreaterThanOrEqual(4);
      for (const { puzzle, size, logic } of pages) {
        expect([size, puzzle.width, puzzle.height]).toEqual(['large', 9, 9]);
        expect(logic.squares).toBeGreaterThanOrEqual(40);
        const concealed = { ...puzzle, solution: puzzle.solution.map((digit) => digit ? 1 : 0) };
        expect(analyzeLogic(concealed)).toEqual(logic);
        expect(meetsDifficulty(logic, difficulty, 'large')).toBe(true);
        expect(countSolutions(concealed)).toBe(1);
        const reached = new Set([puzzle.solution.findIndex(Boolean)]);
        for (const cell of reached) {
          const runs = cellRuns(puzzle, cell);
          expect(runs.map((run) => run.direction).sort()).toEqual(['across', 'down']);
          for (const run of runs) {
            expect(run.cells.length).toBeGreaterThanOrEqual(2);
            expect(run.cells.length).toBeLessThanOrEqual(5);
            run.cells.forEach((next) => reached.add(next));
          }
        }
        expect(reached.size).toBe(logic.squares);
        expect(isComplete(puzzle, { values: puzzle.solution, notes: [] })).toBe(true);
      }
      const first = pages[0]!.puzzle;
      expect(solve(first)).toEqual([first.solution]);
    }
  }, 60_000);

  it('keeps generated networks connected with two real crossing runs and varied run lengths', () => {
    for (let seed = 0; seed < 100; seed++) {
      const puzzle = candidate(172991, seed);
      for (const run of puzzle.runs) {
        expect(run.cells.length).toBeGreaterThanOrEqual(2);
        expect(run.cells.length).toBeLessThanOrEqual(5);
        expect(runProblem(run, puzzle.solution)).toBeNull();
      }
      const white = puzzle.solution.flatMap((digit, cell) => digit ? [cell] : []);
      const reached = new Set([white[0]!]);
      for (let wave = 0; wave < white.length; wave++) {
        for (const run of puzzle.runs) if (run.cells.some((cell) => reached.has(cell))) run.cells.forEach((cell) => reached.add(cell));
      }
      expect(reached.size).toBe(white.length);
      for (const cell of white) expect(cellRuns(puzzle, cell).map((run) => run.direction).sort()).toEqual(['across', 'down']);
    }
  });

  it('screens 180 held-out replays for deduction depth, diversity, digit bias, and complete play', () => {
    const all: GeneratedPage[] = [];
    for (const difficulty of ['gentle', 'steady', 'tricky'] satisfies Difficulty[]) {
      const pages = Array.from({ length: 60 }, (_, index) => generatePage(0xa1290 + index * 104729, difficulty));
      all.push(...pages);
      const shapes = new Set(pages.map(canonicalShape));
      expect(shapes.size).toBeGreaterThanOrEqual(difficulty === 'tricky' ? 4 : 3);
      expect(new Set(pages.map((page) => JSON.stringify(page.puzzle.runs))).size).toBe(60);
      const decisionProfiles = new Set(pages.map((page) => page.puzzle.runs.map((run) => `${run.cells.length}:${run.target}`).sort().join('/')));
      expect(decisionProfiles.size).toBeGreaterThan(50);
      for (const page of pages) {
        expect(meetsDifficulty(page.logic, difficulty)).toBe(true);
        expect(page.attempts).toBeLessThan(30_000);
        expect(countSolutions(page.puzzle)).toBe(1);
        expect(page.logic.placementWaves).toBeGreaterThanOrEqual(3);
        expect(page.logic.openingSingles / page.logic.squares).toBeLessThanOrEqual(.35);
        if (difficulty === 'gentle') expect(page.logic.crossingRounds).toBe(0);
        if (difficulty === 'steady') expect(page.logic.crossingRounds).toBeGreaterThanOrEqual(1);
        if (difficulty === 'tricky') {
          expect(page.logic.crossingRounds).toBeGreaterThanOrEqual(3);
          expect(page.logic.crossingEliminations).toBeGreaterThanOrEqual(16);
          expect(page.logic.openingSingles).toBeLessThanOrEqual(2);
        }
        let game = createGame(page.puzzle);
        for (const [cell, digit] of page.puzzle.solution.entries()) {
          if (!digit) continue;
          game = act(page.puzzle, game, { type: 'select', cell });
          game = act(page.puzzle, game, { type: 'digit', digit });
        }
        expect(isComplete(page.puzzle, game)).toBe(true);
        expect(isComplete(page.puzzle, act(page.puzzle, game, { type: 'undo' }))).toBe(false);
        expect(act(page.puzzle, game, { type: 'restart' }).values.some(Boolean)).toBe(false);
      }
      // Independent search on a representative subset guards against grader/search common errors.
      for (const page of pages.slice(0, 4)) expect(solve(page.puzzle)).toEqual([page.puzzle.solution]);
    }
    const digits = Array<number>(10).fill(0);
    all.forEach((page) => page.puzzle.solution.forEach((digit) => { if (digit) digits[digit] = digits[digit]! + 1; }));
    const total = digits.reduce((a, b) => a + b, 0);
    for (const frequency of digits.slice(1)) {
      expect(frequency / total).toBeGreaterThan(.04);
      expect(frequency / total).toBeLessThan(.22);
    }
    const mean = digits.reduce((sum, frequency, digit) => sum + frequency * digit, 0) / total;
    expect(mean).toBeGreaterThan(4.4);
    expect(mean).toBeLessThan(5.6);
  }, 60_000);
});
