import { storageKey } from '../../src/shared/storage.ts';
import { createGame, emptySumCells, isComplete } from './core.ts';
import type { Game, Puzzle } from './core.ts';
import type { GeneratedPage } from './generator.ts';
import { levels, parseRequest } from './session.ts';

const key = storageKey('kakuro-pocket', 'book-v1');
export const pageLimit = 12;
const undoLimit = 30;
type Request = ReturnType<typeof parseRequest>;
type Edit = Game['history'][number];
interface Bookmark extends Request {
  complete: boolean;
  filled: number;
  total: number;
  clues: string;
  edit: Edit;
  pencil: boolean;
  wholeSum: boolean;
  history: readonly Edit[];
}

function clues(puzzle: Puzzle) {
  return JSON.stringify(puzzle.runs.map(run => [run.direction, run.clue, run.target, ...run.cells]));
}

function validEdit(edit: Edit, puzzle: Puzzle) {
  return edit && Number.isInteger(edit.selected) && !!puzzle.solution[edit.selected]
    && (edit.direction === 'across' || edit.direction === 'down')
    && Array.isArray(edit.values) && edit.values.length === puzzle.solution.length
    && Array.isArray(edit.notes) && edit.notes.length === puzzle.solution.length
    && puzzle.solution.every((light, cell) => {
      const digit = edit.values[cell]!;
      const mask = edit.notes[cell]!;
      return Number.isInteger(digit) && digit >= 0 && digit <= (light ? 9 : 0)
        && Number.isInteger(mask) && mask >= 0 && mask <= (light && !digit ? 1022 : 0) && mask % 2 === 0;
    });
}

function copyEdit({ values, notes, selected, direction }: Edit): Edit {
  return { values, notes, selected, direction };
}

// Regenerate from the URL before trusting saved positions. Never store an answer grid.
export function resume(page: GeneratedPage, mark?: Bookmark): Game {
  const { puzzle } = page;
  const blank = createGame(puzzle);
  if (!mark || mark.clues !== clues(puzzle) || !validEdit(mark.edit, puzzle)) return blank;
  const history = Array.isArray(mark.history) && mark.history.length <= undoLimit
    && mark.history.every((edit: Edit) => validEdit(edit, puzzle)) ? mark.history.map(copyEdit) : [];
  const game = { ...blank, ...copyEdit(mark.edit), pencil: mark.pencil === true, history };
  game.wholeSum = game.pencil && mark.wholeSum === true && emptySumCells(puzzle, game).length >= 2;
  return game;
}

export function readBook(): Bookmark[] {
  try {
    const data: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
    if (!Array.isArray(data)) return [];
    const seen = new Set<string>();
    return (data as Bookmark[]).slice(-pageLimit).filter(mark => {
      if (!mark || !levels.includes(mark.difficulty) || !['pocket', 'large'].includes(mark.size)
        || !Number.isInteger(mark.seed) || mark.seed < 0 || mark.seed > 0xffff_ffff
        || !Number.isInteger(mark.total) || mark.total < 1 || mark.total > 81
        || !Number.isInteger(mark.filled) || mark.filled < 0 || mark.filled > mark.total
        || typeof mark.complete !== 'boolean' || seen.has(mark.key)) return false;
      const request = parseRequest(`seed=${mark.seed}&level=${mark.difficulty}&size=${mark.size}`, 0);
      if (mark.key !== request.key) return false;
      seen.add(mark.key);
      return true;
    });
  } catch { return []; }
}

export function savePage(request: Request, puzzle: Puzzle, game: Game) {
  const marks = readBook().filter(mark => mark.key !== request.key);
  if (game.values.some(Boolean) || game.notes.some(Boolean) || game.history.length) {
    marks.push({
      ...request, filled: game.values.filter(Boolean).length, total: puzzle.solution.filter(Boolean).length,
      complete: isComplete(puzzle, game), clues: clues(puzzle), edit: copyEdit(game),
      pencil: game.pencil, wholeSum: game.wholeSum, history: game.history.slice(-undoLimit),
    });
  }
  const recent = marks.slice(-pageLimit);
  try {
    if (recent.length) sessionStorage.setItem(key, JSON.stringify(recent));
    else sessionStorage.removeItem(key);
    return true;
  } catch { return false; }
}
