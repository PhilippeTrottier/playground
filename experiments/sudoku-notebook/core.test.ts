import { describe, expect, it } from 'vitest';
import { analyze, bit, cells, digits, generate, grade, levels, peers, possible, search, units } from './puzzle.ts';
import type { Level } from './puzzle.ts';
import { applyPin, clock, complete, conflicts, newInk, noteDigits, obstruction, record, restore, start, travel, visibleNotes, write } from './core.ts';
import type { Saved } from './core.ts';

function page(level: Level = 'Steady', seed = 3) {
  return { clues: generate(seed, level), level };
}

describe('puzzle factory', () => {
  it('distinguishes ambiguous, contradictory and finished boards', () => {
    const empty = cells.map(() => 0);
    expect(search(empty).count).toBe(2);
    const filled = search(empty, 1).first;
    expect(complete(filled)).toBe(true);
    expect(search(filled).count).toBe(1);
    filled[0] = filled[1]!;
    expect(complete(filled)).toBe(false);
    expect(search(filled).count).toBe(0);
    expect(conflicts(filled)).toEqual(expect.arrayContaining([0, 1]));
  });

  it.each(levels)('replays distinct unique %s pages with sound deductions', level => {
    const layouts = new Set<string>();
    for (const seed of [0, 1, 3, 5, 9, 12, 18, 42, 178, 0xffffffff]) {
      const clues = generate(seed, level);
      if (seed === 0) expect(clues).toEqual(generate(seed, level));
      layouts.add(clues.map(Number).map(Boolean).join());
      const { count, first } = search(clues);
      expect(count).toBe(1);
      expect(units.every(unit => new Set(unit.map(i => first[i])).size === 9)).toBe(true);
      const steps = analyze(clues)!;
      expect(grade(steps)).toBe(level);
      const moves = steps.filter(step => step.kind === 'single' || step.kind === 'hidden');
      expect(moves.length).toBe(clues.filter(n => !n).length);
      const board = [...clues];
      for (const step of steps) {
        if (step.kind === 'lock' || step.kind === 'pair') {
          // Every elimination must preserve the unique solution at that square.
          expect(step.targets.every(i => !(step.mask & bit(first[i]!)))).toBe(true);
        } else {
          const i = step.targets[0]!;
          expect(board[i]).toBe(0);
          board[i] = Math.log2(step.mask);
          expect(obstruction(board)).toBeUndefined();
        }
      }
      expect(board).toEqual(first);
      if (level === 'Intricate') expect(steps.some(s => s.kind === 'pair')).toBe(true);
    }
    expect(layouts.size).toBe(10);
  }, 20_000);

  it('provides a full play path including a locally legal dead end and recovery', () => {
    const puzzle = page();
    let game = start(puzzle);
    const { first } = search(puzzle.clues);
    const i = game.current.cell;
    const wrong = noteDigits(possible(puzzle.clues, i)).find(n => n !== first[i])!;
    expect(wrong).toBeDefined();
    const mistake = write(game, i, wrong, false);
    expect(mistake.cue).toBe('ink');
    expect(conflicts(mistake.session.current.values)).toEqual([]);
    expect(search(mistake.session.current.values).count).toBe(0);
    game = travel(mistake.session, false);
    const moves = analyze(puzzle.clues)!.filter(s => s.kind === 'single' || s.kind === 'hidden');
    for (const [k, move] of moves.entries()) {
      const next = write(game, move.targets[0]!, Math.log2(move.mask), false);
      expect(next.cue).toBe(k === moves.length - 1 ? 'win' : 'ink');
      game = next.session;
    }
    expect(complete(game.current.values)).toBe(true);
    expect(start(puzzle).current.values).toEqual(puzzle.clues);
  });
});

describe('checking the paper', () => {
  // A Steady page where checking each choice used to solve all 55 blanks.
  const clues = '210080600000040000380020045502090400000000002040000100030010780061304000400000000'
    .split('').map(Number);

  it('keeps plausible choices indistinguishable even when only one can lead to a solution', () => {
    const afterFour = clues.with(2, 4);
    const choices = noteDigits(possible(afterFour, 3)).map(d => afterFour.with(3, d));
    expect(choices.map(grid => search(grid).count)).toEqual([0, 0, 1]);
    expect(choices.every(grid => !obstruction(grid))).toBe(true);
  });

  it('identifies a stranded square and the visible digits blocking it', () => {
    const values = clues.with(7, 9);
    const issue = obstruction(values)!;
    expect(issue.area).toEqual([24]);
    expect(issue.blockers.every(i => peers[24]!.includes(i))).toBe(true);
    expect(new Set(issue.blockers.map(i => values[i]))).toEqual(new Set(digits));
    expect(issue.message).toContain('row 3, column 7');
  });

  it('shows a missing digit and its blockers in rows, columns and boxes', () => {
    const row = clues.with(2, 5);
    expect(obstruction(row)).toMatchObject({ area: units[0], blockers: [13, 25, 68] });
    const column = clues.with(32, 3);
    expect(obstruction(column)?.area).toEqual(units[13]);
    const box = cells.map(() => 0);
    // The top left box has no space for 1, but all rows and columns do.
    box[3] = 1;
    box[27] = 1;
    box[10] = 2;
    box[11] = 3;
    box[19] = 4;
    box[20] = 5;
    expect(obstruction(box)).toMatchObject({ area: units[18], blockers: [3, 27] });
  });
});

describe('notebook', () => {
  it('traces new and replaced ink against the bookmark through erasure and history', () => {
    const game = start(page());
    const i = game.current.cell;
    const j = game.page.clues.indexOf(0, i + 1);
    const saved = write(game, i, 2, false).session;
    const bookmark = saved.current;
    const changed = write(saved, i, 7, false).session;
    const added = write(changed, j, 3, false).session;
    expect(newInk(added.current.values, null)).toEqual([]);
    expect(newInk(added.current.values, bookmark)).toEqual([i, j]);
    expect(newInk(write(added, i, 0, false).session.current.values, bookmark)).toEqual([j]);
    expect(newInk(travel(added, false).current.values, bookmark)).toEqual([i]);
    expect(newInk(travel(changed, false).current.values, bookmark)).toEqual([]);
  });

  it('keeps pinned notes individually reversible and never overwrites ink or clues', () => {
    const initial = start(page('Intricate', 5));
    const mark = bit(5);
    const targets = cells.filter(i => !initial.page.clues[i] && (possible(initial.page.clues, i) & mark));
    let s = initial;
    for (const i of targets) s = applyPin(s, i, 5, true).session;
    expect(s.past).toHaveLength(targets.length);
    expect(targets.every(i => visibleNotes(s.current, i) === mark)).toBe(true);
    const last = targets.at(-1)!;
    const undone = travel(s, false);
    expect(visibleNotes(undone.current, last)).toBe(0);
    expect(travel(undone, true).current).toEqual(s.current);
    expect(applyPin(s, last, 5, true).session.current.notes[last]).toBe(0);

    const placed = applyPin(s, last, 5, false).session;
    const clue = initial.page.clues.findIndex(Boolean);
    for (const pencil of [false, true]) {
      for (const i of [last, clue]) {
        const tap = applyPin(placed, i, 6, pencil);
        expect(tap.cue).toBe('blocked');
        expect(tap.session).toBe(placed);
      }
    }
    expect(write(placed, last, 6, false).session.current.values[last]).toBe(6);
    expect(travel(placed, false).current).toEqual(s.current);
  });

  it('finishes by pinning each digit in turn, with ordinary duplicate and recovery rules', () => {
    let s = start(page());
    const { first } = search(s.page.clues);
    const i = s.current.cell;
    const clue = peers[i]!.find(j => s.page.clues[j])!;
    const n = s.page.clues[clue]!;
    expect(applyPin(s, i, n, true).session).toBe(s);
    const duplicate = applyPin(s, i, n, false);
    expect(conflicts(duplicate.session.current.values)).toContain(i);
    s = travel(duplicate.session, false);
    for (const digit of digits) {
      for (const j of cells.filter(j => !s.page.clues[j] && first[j] === digit)) {
        const tap = applyPin(s, j, digit, false);
        s = tap.session;
        expect(tap.cue).toBe(s.current.values.includes(0) ? 'ink' : 'win');
      }
    }
    expect(s.current.values).toEqual(first);
  });

  it('hides and restores candidates on ink, replacement, erasure and undo', () => {
    const game = start(page());
    const i = game.current.cell;
    const n = noteDigits(possible(game.page.clues, i))[0]!;
    const j = peers[i]!.find(j => !game.page.clues[j] && (possible(game.page.clues, j) & bit(n)))!;
    const noted = write(game, i, n, true).session;
    const placed = write(noted, j, n, false).session;
    expect(visibleNotes(placed.current, i)).toBe(0);
    expect(write(placed, i, n, true).cue).toBe('blocked');
    for (const state of [travel(placed, false), write(placed, j, 0, false).session,
      write(placed, j, n === 9 ? 1 : n + 1, false).session]) {
      expect(visibleNotes(state.current, i)).toBe(bit(n));
    }
    const ink = write(noted, i, n, false).session;
    expect(visibleNotes(ink.current, i)).toBe(0);
    const erased = write(ink, i, 0, false).session;
    expect(visibleNotes(erased.current, i)).toBe(bit(n));
    expect(visibleNotes(write(erased, i, 0, true).session.current, i)).toBe(0);
    expect(write(noted, i, n, true).session.current.notes[i]).toBe(0);
  });

  it('protects printed digits and rejects impossible notes without creating history', () => {
    const s = start(page());
    const i = s.current.cell;
    const clue = peers[i]!.find(j => s.page.clues[j])!;
    const n = s.page.clues[clue]!;
    expect(write(s, clue, 0, false).session).toBe(s);
    expect(write(s, i, n, true).session).toBe(s);
    const duplicate = write(s, i, n, false);
    expect(duplicate.cue).toBe('blocked');
    expect(conflicts(duplicate.session.current.values)).toContain(i);
    expect(travel(duplicate.session, false).current).toEqual(s.current);
  });

  it('round-trips a bookmark, a redo branch, notes and preferences, and supports undo after returning', () => {
    const initial = start(page());
    const i = initial.current.cell;
    const noted = write(initial, i, noteDigits(possible(initial.page.clues, i))[0]!, true).session;
    const s = travel(write(noted, i, 4, false).session, false);
    const save: Saved = {
      version: 1, seconds: 815, pencil: true, muted: true, session: { ...s, bookmark: initial.current },
    };
    const restored = restore(JSON.stringify(save))!;
    expect(restored).toEqual(save);
    const redo = travel(restored.session, true);
    expect(redo.current.values[i]).toBe(4);
    const back = record(redo, redo.bookmark!);
    expect(back.current).toEqual(initial.current);
    expect(travel(back, false).current).toEqual(redo.current);
    expect(write(s, i, 7, false).session.future).toEqual([]);
    expect(clock(3662)).toBe('1:01:02');
  });

  it('bounds history and rejects invalid or corrupted saves', () => {
    let s = start(page());
    for (let i = 0; i < 410; i++) s = write(s, s.current.cell, digits[i % 9]!, false).session;
    expect(s.past.length).toBe(400);
    const save = { session: s, version: 1, muted: false, pencil: false, seconds: 12 };
    expect(restore(JSON.stringify(save))).toBeTruthy();
    expect(restore('{')).toBeNull();
    expect(restore(JSON.stringify({ ...save, seconds: -1 }))).toBeNull();
    expect(restore(JSON.stringify({ ...save, version: 2 }))).toBeNull();
    s.past[0]!.values[s.page.clues.findIndex(Boolean)] = 0;
    expect(restore(JSON.stringify(save))).toBeNull();
  });
});
