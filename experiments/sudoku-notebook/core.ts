import { bit, cells, col, digits, grade, analyze, levels, peers, possible, row, search, units } from './puzzle.ts';
import type { Level } from './puzzle.ts';

export type Page = { clues: number[]; level: Level };
export type Frame = { values: number[]; notes: number[]; cell: number };
export type Session = {
  page: Page;
  past: Frame[];
  current: Frame;
  future: Frame[];
  bookmark: Frame | null;
  checks: number;
};
export const titleFor = (i: number) => `Row ${row(i) + 1}, column ${col(i) + 1}`;
export const noteDigits = (mask: number) => digits.filter(n => mask & bit(n));

export function start(page: Page): Session {
  const current = { values: page.clues, notes: cells.map(() => 0), cell: page.clues.indexOf(0) };
  return { page, current, past: [], future: [], bookmark: null, checks: 0 };
}

export const visibleNotes = (frame: Frame, i: number) =>
  frame.values[i] ? 0 : frame.notes[i]! & possible(frame.values, i);

export function conflicts(values: number[]) {
  return cells.filter(i => values[i] && !(possible(values, i) & bit(values[i])));
}

export type Obstruction = { area: number[]; blockers: number[]; message: string };

// After resolving duplicates, look only for contradictions on the paper.
// Never propagate singles or test the player's entries against a solution.
export function obstruction(values: number[]): Obstruction | undefined {
  const masks = cells.map(i => values[i] ? bit(values[i]) : possible(values, i));
  const stuck = masks.indexOf(0);
  if (stuck !== -1) {
    return {
      area: [stuck],
      blockers: peers[stuck]!.filter(i => values[i]),
      message: `No digit fits row ${row(stuck) + 1}, column ${col(stuck) + 1}. All nine are blocked.`,
    };
  }

  for (const [index, unit] of units.entries()) {
    const available = unit.reduce((mask, i) => mask | masks[i]!, 0);
    const missing = digits.find(n => !(available & bit(n)));
    if (!missing) continue;
    const name = ['Row', 'Column', 'Box'][Math.floor(index / 9)]!;
    const gaps = unit.filter(i => !values[i]);
    return {
      area: unit,
      blockers: cells.filter(i => values[i] === missing && gaps.some(j => peers[j]!.includes(i))),
      message: `${name} ${index % 9 + 1} has no room for ${missing}. Rings mark blockers.`,
    };
  }
}

export function newInk(values: number[], bookmark: Frame | null) {
  return bookmark ? cells.filter(i => values[i] && values[i] !== bookmark.values[i]) : [];
}

export function complete(values: number[]) {
  return !values.includes(0) && !conflicts(values).length;
}

const limit = 400;
export function record(s: Session, current: Frame): Session {
  return { ...s, past: [...s.past.slice(1 - limit), s.current], current, future: [] };
}

export function travel(s: Session, forward: boolean): Session {
  const from = forward ? s.future : s.past;
  const frame = from.at(-1);
  if (!frame) return s;
  return forward
    ? { ...s, past: [...s.past, s.current], current: frame, future: from.slice(0, -1) }
    : { ...s, past: from.slice(0, -1), current: frame, future: [...s.future, s.current] };
}

export type Cue = 'select' | 'ink' | 'pencil' | 'pin' | 'unpin' | 'erase' | 'blocked' | 'unit' | 'undo' | 'page' | 'win' | 'check';
export type Reaction = { session: Session; cue: Cue; message: string };

// With a digit pinned, even a tap meant to inspect a square is a write.
// Protect previous entries until the player explicitly erases or unpins.
export function applyPin(s: Session, cell: number, digit: number, pencil: boolean): Reaction {
  if (s.current.values[cell] && !s.page.clues[cell]) {
    return { session: s, cue: 'blocked', message: 'Digit in place. Erase it or unpin to replace.' };
  }
  return write(s, cell, digit, pencil);
}

export function write(s: Session, cell: number, n: number, pencil: boolean): Reaction {
  const blocked = (message: string): Reaction => ({ session: s, cue: 'blocked', message });
  if (s.page.clues[cell]) return blocked('Printed clue. Choose an empty square.');
  const values = [...s.current.values];
  const notes = [...s.current.notes];
  const finish = (cue: Cue, message: string): Reaction => ({
    session: record(s, { values, notes, cell }), cue, message,
  });
  if (!n) {
    if (!values[cell] && !notes[cell]) return blocked('This square is already clear.');
    if (values[cell]) values[cell] = 0;
    else notes[cell] = 0;
    return finish('erase', 'Erased.');
  }
  if (pencil) {
    if (values[cell]) return blocked('Erase the digit before making notes.');
    if (!(possible(values, cell) & bit(n))) return blocked(`${n} already appears in this row, column or box.`);
    notes[cell] = notes[cell]! ^ bit(n);
    return finish('pencil', `Note ${n} ${notes[cell] & bit(n) ? 'added' : 'removed'}.`);
  }
  if (values[cell] === n) return blocked('Already entered. Use Erase to clear it.');
  values[cell] = n;
  if (conflicts(values).includes(cell)) return finish('blocked', `Repeated ${n}. Check the marked squares.`);
  if (complete(values)) return finish('win', 'Page complete.');
  return finish('ink', `${n} entered.`);
}

export type Saved = { version: 1; session: Session; seconds: number; muted: boolean; pencil: boolean };

function integer(n: number, max: number) {
  return Number.isInteger(n) && n >= 0 && n <= max;
}

export function restore(raw: string): Saved | null {
  try {
    const save = JSON.parse(raw) as Saved;
    if (save.version !== 1 || !integer(save.seconds, 1e9) ||
        typeof save.muted !== 'boolean' || typeof save.pencil !== 'boolean') return null;
    const { page: { clues, level }, past, future, current, bookmark } = save.session;
    const grid = (values: number[]) => Array.isArray(values) && values.length === 81 && values.every(n => integer(n, 9));
    const valid = (f: Frame) => integer(f.cell, 80) && grid(f.values) &&
      Array.isArray(f.notes) && f.notes.length === 81 &&
      cells.every(i => (!clues[i] || (clues[i] === f.values[i] && !f.notes[i])) &&
        integer(f.notes[i]!, 1022) && !(f.notes[i]! & 1));
    if (!integer(save.session.checks, 1e9) || !grid(clues) || clues.filter(Boolean).length < 17 || !clues.includes(0) ||
        !levels.includes(level) || !Array.isArray(past) || !Array.isArray(future) ||
        past.length + future.length > limit || ![...past, current, ...future].every(valid) ||
        (bookmark !== null && !valid(bookmark))) return null;
    const steps = analyze(clues);
    if (!steps || grade(steps) !== level || search(clues).count !== 1) return null;
    return save;
  } catch {
    return null;
  }
}

export function clock(seconds: number) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  return (hours ? hours + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
}
