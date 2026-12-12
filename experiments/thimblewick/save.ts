import { storageKey } from '../../src/shared/storage.ts';
import { inspect } from './core.ts';
import { boardAt, total } from './journey.ts';

export interface Book {
  version: 1;
  cleared: number;
  index: number;
  state: string;
  pending: string;
  sound: boolean;
}

export const slot = storageKey('thimblewick', 'album');
export const spare = storageKey('thimblewick', 'previous');
export const disabled = 'Saving unavailable. Keep this tab open.';
export const blank = (): Book => ({ version: 1, cleared: 0, index: 0, state: boardAt(0).start, pending: '', sound: true });

function valid(index: number, state: string, cleared: boolean) {
  const board = boardAt(index);
  if (typeof state !== 'string' || state.length !== board.start.length ||
      !board.cells.every(i => board.start[i] === '#' ? state[i] === '#' : /[.ox]/.test(state[i]!))) return false;
  return cleared || !inspect(board, state).won;
}

export function parse(raw: string | null) {
  if (!raw) return;
  try {
    const b = JSON.parse(raw) as Book;
    if (b.version !== 1 || !Number.isInteger(b.cleared) || b.cleared < 0 || b.cleared > total ||
        !Number.isInteger(b.index) || b.index < 0 || b.index > b.cleared || b.index >= total ||
        typeof b.sound !== 'boolean' || !valid(b.index, b.state, b.index < b.cleared) ||
        (b.index < b.cleared && b.cleared < total ? !valid(b.cleared, b.pending, false) : b.pending !== '')) return;
    return b;
  } catch { return; }
}

export function load(getStorage = () => localStorage) {
  try {
    const storage = getStorage();
    const raw = storage.getItem(slot);
    const current = parse(raw);
    if (current) return { book: current, warning: '' };
    const backup = storage.getItem(spare);
    const previous = parse(backup);
    if (previous) return { book: previous, warning: 'Previous save restored.' };
    return { book: blank(), warning: raw || backup ? 'Damaged save. Starting over.' : '' };
  } catch { return { book: blank(), warning: disabled }; }
}

export function save(book: Book, erase = false, getStorage = () => localStorage) {
  try {
    const storage = getStorage();
    const raw = storage.getItem(slot);
    const next = JSON.stringify(book);
    if (erase) storage.removeItem(spare);
    else if (raw && raw !== next && parse(raw)) storage.setItem(spare, raw);
    storage.setItem(slot, next);
    return true;
  } catch { return false; }
}

export function visit(book: Book, index: number): Book {
  if (!Number.isInteger(index) || index < 0 || index > book.cleared || index >= total) return book;
  const pending = book.index === book.cleared ? book.state : book.pending;
  const resume = index === book.cleared;
  return { ...book, index, state: resume ? pending : boardAt(index).start,
    pending: resume || book.cleared === total ? '' : pending };
}

export function record(book: Book, state: string): Book {
  if (book.index !== book.cleared || !inspect(boardAt(book.index), state).won) return { ...book, state };
  const cleared = book.cleared + 1;
  return { ...book, state, cleared, pending: cleared < total ? boardAt(cleared).start : '' };
}
