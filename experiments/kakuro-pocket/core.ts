export type Direction = 'across' | 'down';
export interface Run {
  id: number;
  clue: number;
  direction: Direction;
  target: number;
  cells: readonly number[];
}
export interface Puzzle {
  name: string;
  mood: string;
  width: number;
  height: number;
  solution: readonly number[];
  runs: readonly Run[];
}
interface Page {
  values: readonly number[];
  notes: readonly number[];
}
interface Edit extends Page {
  selected: number;
  direction: Direction;
}
export interface Game extends Edit {
  pencil: boolean;
  wholeSum: boolean;
  history: readonly Edit[];
  undone: readonly number[];
  revision: number;
  notice: string;
}
export type Action =
  | { type: 'select'; cell: number; direction?: Direction }
  | { type: 'move'; dx: number; dy: number }
  | { type: 'digit'; digit: number }
  | { type: 'erase' | 'pencil' | 'wholeSum' | 'undo' | 'restart' };

/** The zero border holds the triangular sum clues; zero inside a page is a block. */
export function makePuzzle(name: string, mood: string, rows: readonly (readonly number[])[]): Puzzle {
  const width = (rows[0]?.length ?? 0) + 1;
  const height = rows.length + 1;
  const solution = Array<number>(width * height).fill(0);
  rows.forEach((row, y) => row.forEach((digit, x) => { solution[(y + 1) * width + x + 1] = digit; }));
  const runs: Run[] = [];
  for (const direction of ['across', 'down'] as const) {
    const step = direction === 'across' ? 1 : width;
    solution.forEach((digit, cell) => {
      if (!digit || solution[cell - step]) return;
      const cells: number[] = [];
      let next = cell;
      while (next < solution.length && solution[next] && (direction === 'down' || Math.floor(next / width) === Math.floor(cell / width))) {
        cells.push(next);
        next += step;
      }
      runs.push({ id: runs.length, clue: cell - step, direction, target: cells.reduce((sum, index) => sum + solution[index]!, 0), cells });
    });
  }
  return { name, mood, width, height, solution, runs };
}

const combinationCache = new Map<string, readonly (readonly number[])[]>();
export function combinations(length: number, target: number): readonly (readonly number[])[] {
  const key = `${length}/${target}`;
  const cached = combinationCache.get(key);
  if (cached) return cached;
  const result: number[][] = [];
  function choose(next: number, left: number, total: number, digits: number[]) {
    if (left === 0) {
      if (total === 0) result.push(digits);
      return;
    }
    for (let digit = next; digit <= 9 && digit <= total; digit++) choose(digit + 1, left - 1, total - digit, [...digits, digit]);
  }
  if (Number.isInteger(length) && length >= 1 && length <= 9 && Number.isInteger(target)) choose(1, length, target, []);
  combinationCache.set(key, result);
  return result;
}

export function matchingCombinations(run: Run, values: readonly number[]): readonly (readonly number[])[] {
  const used = run.cells.map((cell) => values[cell] ?? 0).filter(Boolean);
  if (new Set(used).size !== used.length) return [];
  return combinations(run.cells.length, run.target).filter((digits) => used.every((digit) => digits.includes(digit)));
}

export function runProblem(run: Run, values: readonly number[]): string | null {
  const filled = run.cells.map((cell) => values[cell] ?? 0).filter(Boolean);
  if (new Set(filled).size !== filled.length) return 'A digit is repeated in this sum.';
  const total = filled.reduce((sum, digit) => sum + digit, 0);
  if (total > run.target) return `These digits exceed ${run.target}.`;
  if (filled.length === run.cells.length && total !== run.target) return `These digits add to ${total}, rather than ${run.target}.`;
  if (matchingCombinations(run, values).length === 0) return `These digits cannot finish a sum of ${run.target}.`;
  return null;
}

export function conflicts(puzzle: Puzzle, values: readonly number[]): Set<number> {
  return new Set(puzzle.runs.filter((run) => runProblem(run, values)).flatMap((run) => [...run.cells]));
}

export function isComplete(puzzle: Puzzle, game: Page): boolean {
  return puzzle.solution.every((digit, cell) => !digit || Boolean(game.values[cell])) && conflicts(puzzle, game.values).size === 0;
}

export function cellRuns(puzzle: Puzzle, cell: number): readonly Run[] {
  return puzzle.runs.filter((run) => run.cells.includes(cell));
}

export function emptySumCells(puzzle: Puzzle, game: Game): readonly number[] {
  const run = cellRuns(puzzle, game.selected).find((item) => item.direction === game.direction);
  return run?.cells.filter((cell) => !game.values[cell]) ?? [];
}

export function noteState(game: Game, cells: readonly number[], digit: number): boolean | 'mixed' {
  const marked = cells.filter((cell) => game.notes[cell]! & (1 << digit)).length;
  if (!marked) return false;
  return marked === cells.length ? true : 'mixed';
}

export function createGame(puzzle: Puzzle): Game {
  return {
    values: puzzle.solution.map(() => 0), notes: puzzle.solution.map(() => 0),
    selected: puzzle.solution.findIndex(Boolean), direction: 'across', pencil: false, wholeSum: false,
    history: [], undone: [], revision: 0, notice: '',
  };
}

function commit(game: Game, values: readonly number[], notes: readonly number[], notice = ''): Game {
  return {
    ...game, values, notes, notice, revision: game.revision + 1,
    undone: [],
    history: [...game.history.slice(-299), {
      values: game.values, notes: game.notes, selected: game.selected, direction: game.direction,
    }],
  };
}

export function act(puzzle: Puzzle, game: Game, action: Action): Game {
  if (action.type === 'select') {
    if (!Number.isInteger(action.cell) || !puzzle.solution[action.cell]) return game;
    return { ...game, selected: action.cell, direction: action.direction ?? game.direction, wholeSum: false, undone: [], notice: '' };
  }
  if (action.type === 'move') {
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => x === action.dx && y === action.dy)) return game;
    let x = game.selected % puzzle.width + action.dx;
    let y = Math.floor(game.selected / puzzle.width) + action.dy;
    while (x >= 0 && x < puzzle.width && y >= 0 && y < puzzle.height) {
      const cell = y * puzzle.width + x;
      if (puzzle.solution[cell]) return { ...game, selected: cell, direction: action.dx ? 'across' : 'down', wholeSum: false, undone: [], notice: '' };
      x += action.dx;
      y += action.dy;
    }
    return game;
  }
  if (action.type === 'pencil') return { ...game, pencil: !game.pencil, wholeSum: false, undone: [], notice: game.pencil ? 'Ink mode. Digits fill a square.' : 'Pencil mode. Tap digits to mark this square.' };
  if (action.type === 'wholeSum') {
    if (!game.pencil || emptySumCells(puzzle, game).length < 2) return game;
    return { ...game, wholeSum: !game.wholeSum, undone: [], notice: '' };
  }
  if (action.type === 'restart') return { ...createGame(puzzle), revision: game.revision + 1, notice: 'Fresh page. All entries and notes cleared.' };
  if (action.type === 'undo') {
    const previous = game.history.at(-1);
    if (!previous) return game;
    const undone = previous.values.flatMap((value, index) =>
      value !== game.values[index] || previous.notes[index] !== game.notes[index] ? [index] : []);
    const next = {
      ...game, ...previous, undone, history: game.history.slice(0, -1), revision: game.revision + 1,
      notice: undone.length > 1 ? `Undid notes in ${undone.length} squares.` : 'Last edit undone.',
    };
    // Never silently arm a different whole sum when going back through history.
    if (next.wholeSum && (next.selected !== game.selected || next.direction !== game.direction || emptySumCells(puzzle, next).length < 2)) {
      next.wholeSum = false;
    }
    if (!next.wholeSum) next.selected = undone[0] ?? previous.selected;
    return next;
  }
  if (isComplete(puzzle, game)) return game;
  const cell = game.selected;
  if (!puzzle.solution[cell]) return game;
  const cells = game.wholeSum ? emptySumCells(puzzle, game) : [cell];
  const values = [...game.values];
  const notes = [...game.notes];
  if (action.type === 'erase') {
    if (!cells.some((index) => values[index] || notes[index])) return game;
    for (const index of cells) {
      values[index] = 0;
      notes[index] = 0;
    }
    return commit(game, values, notes, game.wholeSum ? 'Sum notes erased.' : 'Square erased.');
  }
  if (action.type !== 'digit' || !Number.isInteger(action.digit) || action.digit < 1 || action.digit > 9) return game;
  if (game.pencil) {
    if (!game.wholeSum && values[cell]) return { ...game, notice: 'Erase this square before adding pencil notes.' };
    const remove = noteState(game, cells, action.digit) === true;
    const bit = 1 << action.digit;
    for (const index of cells) notes[index] = remove ? notes[index]! & ~bit : notes[index]! | bit;
    return commit(game, game.values, notes, `Note ${action.digit} ${remove ? 'removed' : 'added'}.`);
  }
  if (values[cell] === action.digit) return game;
  values[cell] = action.digit;
  notes[cell] = 0;
  return commit(game, values, notes, `${action.digit} written.`);
}

/** Solver uses only the sum clues and the supplied entries, never the answer digits. */
export function solve(puzzle: Puzzle, entries: readonly number[] = [], limit = 2): readonly (readonly number[])[] {
  if (!Number.isInteger(limit) || limit < 1) return [];
  if (entries.some((digit, cell) => !Number.isInteger(digit) || digit < 0 || digit > 9 || (digit && !puzzle.solution[cell]))) return [];
  const values = puzzle.solution.map((_, cell) => entries[cell] ?? 0);
  const byCell = puzzle.solution.map((_, cell) => cellRuns(puzzle, cell));
  const solutions: number[][] = [];
  function search(current: number[]) {
    if (solutions.length >= limit || puzzle.runs.some((run) => runProblem(run, current))) return;
    let chosen = -1;
    let choices: number[] = [];
    for (let cell = 0; cell < current.length; cell++) {
      if (!puzzle.solution[cell] || current[cell]) continue;
      let possible = [1, 2, 3, 4, 5, 6, 7, 8, 9];
      for (const run of byCell[cell]!) {
        const used = run.cells.map((index) => current[index]);
        const allowed = new Set(matchingCombinations(run, current).flatMap((digits) => digits.filter((digit) => !used.includes(digit))));
        possible = possible.filter((digit) => allowed.has(digit));
      }
      if (!possible.length) return;
      if (chosen < 0 || possible.length < choices.length) { chosen = cell; choices = possible; }
      if (choices.length === 1) break;
    }
    if (chosen < 0) { solutions.push(current); return; }
    for (const digit of choices) {
      const next = [...current];
      next[chosen] = digit;
      search(next);
    }
  }
  search(values);
  return solutions;
}

export function snapshot(puzzle: Puzzle, game: Game): string {
  return Array.from({ length: puzzle.height }, (_, row) =>
    puzzle.solution.slice(row * puzzle.width, (row + 1) * puzzle.width).map((digit, column) =>
      digit ? String(game.values[row * puzzle.width + column] || '.') : '#',
    ).join(' '),
  ).join('\n');
}
