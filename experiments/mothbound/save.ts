import { storageKey } from '../../src/shared/storage.ts';
import { replay } from './core.ts';
import { boardAt, total } from './journey.ts';

export interface Logbook {
  version: 1;
  best: number[];
  index: number;
  moves: string;
  pending: string;
  sound: boolean;
}

export const blank = (): Logbook => ({ version: 1, best: [], index: 0, moves: '', pending: '', sound: true });
export const decode = (moves: string) => Array.from(moves, c => parseInt(c, 12));
export const slot = storageKey('mothbound', 'journey');
const backup = storageKey('mothbound', 'previous');

function validMoves(index: number, moves: string, cleared: boolean) {
  if (typeof moves !== 'string' || moves.length > 100_000 || !/^[0-9ab]*$/.test(moves)) return false;
  const board = boardAt(index);
  const latest = replay(board, decode(moves))?.at(-1);
  return !!latest && (cleared || latest.lit !== board.all);
}

function parse(value: string | null) {
  if (!value) return;
  try {
    const book = JSON.parse(value) as Logbook;
    if (book.version !== 1 || !Array.isArray(book.best) || book.best.length > total ||
        !book.best.every(n => Number.isSafeInteger(n) && n > 0) ||
        !Number.isInteger(book.index) || book.index < 0 || book.index > book.best.length ||
        book.index >= total || typeof book.sound !== 'boolean' ||
        !validMoves(book.index, book.moves, book.index < book.best.length) ||
        (book.pending !== '' && (book.index === book.best.length || book.best.length >= total || !validMoves(book.best.length, book.pending, false)))) return;
    return book;
  } catch { return; }
}

export const unavailable = 'Saving unavailable. Keep this tab open.';

export function load(getStorage = () => localStorage) {
  try {
    const storage = getStorage();
    const raw = storage.getItem(slot);
    const data = parse(raw);
    if (data) return { data, warning: '' };
    const other = storage.getItem(backup);
    const previous = parse(other);
    if (previous) return { data: previous, warning: 'Restored the previous checkpoint.' };
    return { data: blank(), warning: raw || other ? 'Damaged notes. Starting at Honey Hill.' : '' };
  } catch { return { data: blank(), warning: unavailable }; }
}

export function save(book: Logbook, erase = false, getStorage = () => localStorage) {
  try {
    const storage = getStorage();
    const raw = storage.getItem(slot);
    if (erase) storage.removeItem(backup);
    else if (raw && parse(raw) && raw !== JSON.stringify(book)) storage.setItem(backup, raw);
    storage.setItem(slot, JSON.stringify(book));
    return true;
  } catch { return false; }
}

export function visit(book: Logbook, index: number): Logbook {
  const frontier = book.best.length;
  if (index > frontier || index < 0 || index >= total || !Number.isInteger(index)) return book;
  const pending = book.index === frontier ? book.moves : book.pending;
  return { ...book, index, moves: index === frontier ? pending : '', pending: index === frontier ? '' : pending };
}

export function record(book: Logbook, moves: string, solved: boolean): Logbook {
  if (!solved) return { ...book, moves };
  const best = [...book.best];
  best[book.index] = Math.min(best[book.index] ?? Infinity, moves.length);
  return { ...book, best, moves };
}
