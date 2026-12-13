import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pageLimit, readBook, resume, savePage } from './book.ts';
import { act, createGame, isComplete } from './core.ts';
import { generatePage } from './generator.ts';
import { parseRequest } from './session.ts';

const request = parseRequest('?seed=4163100646&size=large', 0);
const page = generatePage(request.seed, request.difficulty, 30000, request.size);
const { puzzle } = page;
const blank = createGame(puzzle);
const ink = act(puzzle, blank, { type: 'digit', digit: 9 });
let raw: string | null;
beforeEach(() => {
  raw = null;
  vi.stubGlobal('sessionStorage', {
    getItem: () => raw,
    setItem: (_: string, value: string) => { raw = value; },
    removeItem: () => { raw = null; },
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

it('restores only the player’s marks and brings a distant whole-sum undo back to the changed cells', () => {
  let game = act(puzzle, ink, { type: 'select', cell: 11, direction: 'down' });
  game = act(puzzle, game, { type: 'pencil' });
  game = act(puzzle, game, { type: 'digit', digit: 8 });
  game = act(puzzle, game, { type: 'wholeSum' });
  game = act(puzzle, game, { type: 'digit', digit: 8 });
  savePage(request, puzzle, game);
  expect(raw).not.toContain('solution');
  const loaded = resume(page, readBook()[0]);
  expect(loaded).toEqual({ ...game, revision: 0, notice: '' });
  const away = act(puzzle, loaded, { type: 'select', cell: 80, direction: 'across' });
  const undone = act(puzzle, away, { type: 'undo' });
  expect(undone).toMatchObject({ selected: 20, direction: 'down', undone: [20, 29], wholeSum: false });
  expect(undone.notes[11]).toBe(1 << 8);
  expect(undone.values[10]).toBe(9);
  expect(act(puzzle, undone, { type: 'select', cell: 80 }).undone).toEqual([]);
});

it('keeps completions reversible, caps reload history and forgets a cleared page', () => {
  let game = blank;
  puzzle.solution.forEach((digit, cell) => {
    if (!digit) return;
    game = act(puzzle, game, { type: 'select', cell });
    game = act(puzzle, game, { type: 'digit', digit });
  });
  savePage(request, puzzle, game);
  const loaded = resume(page, readBook()[0]);
  expect(isComplete(puzzle, loaded)).toBe(true);
  expect(loaded.history).toHaveLength(30);
  expect(isComplete(puzzle, act(puzzle, loaded, { type: 'undo' }))).toBe(false);
  savePage(request, puzzle, act(puzzle, loaded, { type: 'restart' }));
  expect(raw).toBeNull();
});

it('handles invalid data, stale clues, damaged undo and unavailable storage', () => {
  raw = '{';
  expect(readBook()).toEqual([]);
  savePage(request, puzzle, ink);
  const mark = readBook()[0]!;
  raw = JSON.stringify([null, { ...mark, key: 'other' }, mark, mark]);
  expect(readBook()).toEqual([mark]);
  expect(resume(page, { ...mark, clues: '' })).toEqual(blank);
  for (const edit of [{ ...mark.edit, selected: 0 }, { ...mark.edit, notes: [] },
    { ...mark.edit, values: mark.edit.values.map(value => value * 2) },
    { ...mark.edit, notes: mark.edit.notes.map(() => 1) }]) {
    expect(resume(page, { ...mark, edit })).toEqual(blank);
    expect(resume(page, { ...mark, history: [edit] })).toMatchObject({ values: ink.values, history: [] });
  }
  vi.stubGlobal('sessionStorage', undefined);
  expect(readBook()).toEqual([]);
  expect(savePage(request, puzzle, ink)).toBe(false);
});

it('keeps recent edits across sizes without merging pages with the same seed', () => {
  for (let seed = 0; seed < pageLimit; seed++) savePage(parseRequest('', seed), puzzle, ink);
  savePage(parseRequest('', 0), puzzle, ink);
  savePage(parseRequest('?size=large', 0), puzzle, ink);
  const keys = readBook().map(mark => mark.key);
  expect(keys).toHaveLength(pageLimit);
  expect(keys).not.toContain('gentle/1');
  expect(keys).toContain('gentle/0');
  expect(keys).toContain('large/gentle/0');
});
