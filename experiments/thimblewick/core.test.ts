import { describe, expect, it } from 'vitest';
import { change, inspect, quilt } from './core.ts';
import type { Quilt } from './core.ts';
import { boardAt, chapters, perChapter, total } from './journey.ts';
import { blank, disabled, load, parse, record, save, slot, spare, visit } from './save.ts';
import { solve } from './solve.ts';

// Independent of deductions. Enumerate non-touching rows, pruning filled counts as we go.
function countSolutions(board: Quilt) {
  const { size, count, cells, groups } = board;
  const rows = Array.from({ length: size }, (_, row) => {
    const possible = cells.filter(i => Math.floor(i / size) === row && board.start[i] !== '#');
    return count === 1 ? possible.map(i => [i]) :
      possible.flatMap(a => possible.filter(b => b > a + 1).map(b => [a, b]));
  });
  const membership = cells.map(i => board.belongs[i]!.map(g => groups.indexOf(g)));
  const remaining = groups.map(g => g.need);
  const ends = groups.map(g => Math.floor(Math.max(...g.cells) / size));
  const closing = rows.map((_, y) => groups.flatMap((_, j) => ends[j] === y ? [j] : []));
  let found = 0;
  function add(row: number, previous: number[]) {
    if (row === size) { found++; return; }
    for (const line of rows[row]!) {
      if (line.some(i => previous.some(j => Math.abs(i % size - j % size) <= 1))) continue;
      let valid = true;
      for (const i of line) {
        for (const j of membership[i]!) if (--remaining[j]! < 0) valid = false;
      }
      if (valid && closing[row]!.every(j => !remaining[j])) add(row + 1, line);
      for (const i of line) for (const j of membership[i]!) remaining[j]!++;
      if (found > 1) return;
    }
  }
  add(0, []);
  return found;
}

describe('Thimblewick', () => {
  it('has one answer for every quilt and no repeated placements', () => {
    const layouts = new Set<string>();
    expect(total).toBe(perChapter * chapters.length);
    for (let i = 0; i < total; i++) {
      const b = boardAt(i);
      expect(countSolutions(b), 'Quilt ' + i).toBe(1);
      for (const letter of 'abc') expect([0, 2]).toContain(b.clues.split(letter).length - 1);
      for (const label of new Set(b.print)) {
        const connected = new Set([b.print.indexOf(label)]);
        for (const j of connected) {
          for (const k of b.around[j]!) {
            if (b.print[k] === label && [1, b.size].includes(Math.abs(j - k))) connected.add(k);
          }
        }
        expect(connected.size).toBe(b.print.split(label).length - 1);
      }
      const answer = solve(b);
      expect(answer.result).toBe('done');
      layouts.add(answer.state.replace(/[^o]/g, '.'));
    }
    expect(layouts.size).toBe(total);
  });

  it('reaches the ending with logical steps, checking every save and active clue', () => {
    let book = blank();
    let placements = 0;
    let direct = 0;
    const count = { place: 0, space: 0, lock: 0, test: 0 };
    for (let i = 0; i < total; i++) {
      const b = boardAt(i);
      expect(book.index).toBe(i);
      expect(book.state).toBe(b.start);
      for (const step of solve(b).steps) {
        count[step.rule]++;
        if (step.rule === 'place') {
          const { block } = inspect(b, book.state);
          const available = step.group.cells.filter(j => book.state[j] === 'o' ||
            (book.state[j] === '.' && !block.has(j)));
          if (available.length === step.group.need) direct++;
        }
        for (const j of step.targets) {
          const view = inspect(b, book.state);
          expect(view.block.has(j)).toBe(false);
          expect(book.state[j]).toBe('.');
          book = record(book, change(book.state, [j], step.mark));
          if (step.mark === 'o') placements++;
        }
      }
      expect(book.cleared).toBe(i + 1);
      expect(inspect(b, book.state).won).toBe(true);
      expect(parse(JSON.stringify(book))).toEqual(book);
      if (i + 1 < total) book = visit(book, i + 1);
    }
    expect(placements).toBe(1924);
    expect(direct).toBe(1187);
    expect(count).toEqual({ place: 1610, space: 973, lock: 225, test: 33 });
    expect(book.pending).toBe('');
    expect(visit(book, total)).toBe(book);
  });

  it('counts diagonal, bell and pair clues separately and prevents touching', () => {
    const b = quilt('11/0000111122223333/a....B1.......a');
    expect(b.groups.find(g => g.anchor === 5)?.cells).toEqual([0, 2, 8, 10]);
    expect(b.groups.find(g => g.anchor === 6)?.cells).toEqual([1, 2, 3, 5, 7, 9, 10, 11]);
    const view = inspect(b, change(b.start, [0], 'o'));
    expect(view.block.get(14)).toBe('Pair A is full.');
    expect(view.block.get(10)).toContain('Diamond');
    expect(inspect(b, change(b.start, [1, 4], 'o')).problem).toContain('corners');
  });

  it('shows direct exclusions without reporting a distant shortage or endorsing a cross', () => {
    const b = boardAt(16);
    const badCat = change(b.start, [9], 'o');
    const goodCat = change(b.start, [43], 'o');
    for (const state of [badCat, goodCat, change(b.start, [43], 'x'), change(b.start, [9], 'x')]) {
      const view = inspect(b, state);
      expect(view.problem).toBe('');
      expect(view.conflict.size).toBe(0);
      expect(view.won).toBe(false);
    }
    const view = inspect(b, badCat);
    expect(view.block.get(2)).toContain('corners');
    expect(view.block.get(3)).toContain('corners');
    expect(solve(b, badCat).result).toBe('error');
    expect(solve(b, goodCat).result).toBe('done');
  });

  it('requires every clue at the finish even if every row and patch is filled', () => {
    const b = quilt('11/0000111122223333/a..a');
    const result = inspect(b, change(b.start, [1, 7, 8, 14], 'o'));
    expect(result.won).toBe(false);
    expect(result.problem).toContain('clues');
    expect(result.conflict.size).toBe(0);
  });

  it('preserves trials on reload and album visits and discards only broken bookmarks', () => {
    const index = 16;
    const b = boardAt(index);
    const state = change(b.start, [43], 'o');
    const old = { ...blank(), index, cleared: index, state };
    expect(parse(JSON.stringify(old))).toEqual(old);
    const trial = record(old, change(state, [9], 'o'), state);
    const replay = visit(trial, 0);
    const loaded = parse(JSON.stringify(replay))!;
    expect(visit(loaded, index)).toEqual(trial);
    expect(parse(JSON.stringify({ ...replay, pendingTrial: 'bad' }))?.pending).toBe(trial.state);
    expect(parse(JSON.stringify({ ...trial, trial: 'bad' }))).toEqual({ ...old, state: trial.state });
    const finished = record(trial, solve(b).state, state);
    expect(finished.trial).toBeUndefined();
    expect(finished.cleared).toBe(index + 1);
  });

  it('keeps the furthest marks intact across replays, errors and chapter transitions', () => {
    const index = perChapter;
    const current = { ...blank(), index, cleared: index, state: boardAt(index).start };
    const marked = record(current, change(current.state, [0, 1], 'x'));
    const past = visit(marked, 0);
    expect(visit(past, index + 1)).toBe(past);
    expect(parse(JSON.stringify(past))).toEqual(past);
    const replay = record(past, solve(boardAt(0)).state);
    expect(visit(visit(replay, 2), index)).toEqual(marked);
    expect(parse(JSON.stringify({ ...past, pending: 'bad' }))).toBeUndefined();
    expect(parse(JSON.stringify({ ...current, state: solve(boardAt(index)).state }))).toBeUndefined();
    expect(parse(JSON.stringify({ ...current, state: current.state.replace('#', '.') }))).toBeUndefined();
    expect(parse(JSON.stringify({ ...past, version: 2 }))).toBeUndefined();
  });

  it('restores a valid checkpoint, handles denied storage and deletes both copies', () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => { map.set(key, value); },
      removeItem: (key: string) => { map.delete(key); },
    } as Storage;
    const first = record(blank(), change(blank().state, [0], 'x'));
    expect(save(first, false, () => storage)).toBe(true);
    save(blank(), false, () => storage);
    map.set(slot, 'oops');
    expect(load(() => storage).book).toEqual(first);
    save(blank(), true, () => storage);
    expect(map.has(spare)).toBe(false);
    expect(load(() => storage).book).toEqual(blank());
    const deny = (): Storage => { throw new Error('denied'); };
    expect(save(first, false, deny)).toBe(false);
    expect(load(deny).warning).toBe(disabled);
  });
});
