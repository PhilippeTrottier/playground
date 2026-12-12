import { proveOpening } from './logic.ts';

export const difficulties = {
  meadow: { width: 9, height: 9, mines: 10, title: 'Meadow' },
  hillside: { width: 16, height: 16, mines: 40, title: 'Hillside' },
  mountain: { width: 30, height: 16, mines: 99, title: 'Mountain' },
} as const;
export type Difficulty = keyof typeof difficulties;
export interface Settings {
  difficulty: Difficulty;
  noGuess: boolean;
  seed: number;
  opening: number | null;
}
export interface Cell {
  mine: boolean;
  adjacent: number;
  revealed: boolean;
  flagged: boolean;
}
export interface Game {
  difficulty: Difficulty;
  noGuess: boolean;
  width: number;
  height: number;
  mines: number;
  seed: number;
  cells: Cell[];
  status: 'ready' | 'playing' | 'won' | 'lost';
  opening: number | null;
  exploded: number | null;
  elapsedMs: number;
  moves: number;
}
export type Action = { type: 'reveal' | 'flag' | 'chord'; index: number };
export type VisibleCell = 'covered' | 'flag' | 'mine' | 'wrong-flag' | number;

export function readSettings(search: string): Settings {
  const params = new URLSearchParams(search);
  const requested = params.get('level');
  const difficulty: Difficulty =
    requested === 'hillside' || requested === 'mountain' ? requested : 'meadow';
  const rawSeed = params.get('seed');
  const seed =
    rawSeed && /^\d+$/.test(rawSeed) && Number(rawSeed) <= 4_294_967_295 ? Number(rawSeed) : 38_239;
  const rawOpening = params.get('open');
  const opening = rawOpening !== null && /^\d+$/.test(rawOpening) ? Number(rawOpening) : null;
  const { width, height } = difficulties[difficulty];
  return {
    difficulty,
    noGuess: params.get('mode') === 'logic',
    seed,
    opening: opening !== null && opening < width * height ? opening : null,
  };
}

export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function neighbors(index: number, width: number, height: number): number[] {
  const x = index % width;
  const y = Math.floor(index / width);
  const result: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx,
        ny = y + dy;
      if ((dx || dy) && nx >= 0 && nx < width && ny >= 0 && ny < height)
        result.push(ny * width + nx);
    }
  return result;
}

export function createGame(difficulty: Difficulty, seed: number, noGuess = false): Game {
  const { width, height, mines } = difficulties[difficulty];
  return {
    difficulty,
    noGuess,
    width,
    height,
    mines,
    seed: seed >>> 0,
    cells: Array.from({ length: width * height }, () => ({
      mine: false,
      adjacent: 0,
      revealed: false,
      flagged: false,
    })),
    status: 'ready',
    opening: null,
    exploded: null,
    elapsedMs: 0,
    moves: 0,
  };
}

function shuffle(positions: number[], next: () => number): void {
  for (let i = positions.length - 1; i > 0; i--) {
    const other = Math.floor(next() * (i + 1));
    const held = positions[i];
    positions[i] = positions[other] ?? 0;
    positions[other] = held ?? 0;
  }
}

// Try the classic shuffle first. Rejected layouts consume the next part of
// the seeded stream, independent of player flags, timing and device speed.
function selectLayout(game: Game, opening: number, around: number[][], seed: number): number[] | null {
  const excluded = new Set([opening, ...around[opening]!]);
  const positions = around.map((_, index) => index).filter((index) => !excluded.has(index));
  const next = random(seed);
  const mined = new Uint8Array(around.length);
  const uncover = (index: number) => around[index]!.reduce((count, i) => count + mined[i]!, 0);
  for (let attempt = 0; attempt < 256; attempt++) {
    shuffle(positions, next);
    const layout = positions.slice(0, game.mines);
    if (!game.noGuess) return layout;
    mined.fill(0);
    for (const i of layout) mined[i] = 1;
    if (proveOpening(around, game.mines, opening, uncover)) return layout;
  }
  return null;
}

function plant(game: Game, opening: number): void {
  const around = game.cells.map((_, i) => neighbors(i, game.width, game.height));
  // Seed zero is exhaustively checked at every possible opening as a
  // bounded fallback. It goes through the same proof as any other seed.
  const layout = selectLayout(game, opening, around, game.seed)
    ?? selectLayout(game, opening, around, 0);
  if (!layout) throw new Error('Could not find a deduction-only opening.');
  for (const index of layout) {
    const cell = game.cells[index];
    if (cell) cell.mine = true;
  }
  game.cells.forEach((cell, index) => {
    cell.adjacent = around[index]!.filter(
      (neighbor) => game.cells[neighbor]?.mine,
    ).length;
  });
  game.opening = opening;
  game.status = 'playing';
}

function reveal(game: Game, start: number): void {
  const queue = [start];
  const visited = new Set<number>();
  while (queue.length) {
    const index = queue.pop();
    if (index === undefined || visited.has(index)) continue;
    visited.add(index);
    const cell = game.cells[index];
    if (!cell || cell.revealed || cell.flagged) continue;
    cell.revealed = true;
    if (cell.mine) {
      game.status = 'lost';
      game.exploded = index;
      return;
    }
    if (cell.adjacent === 0) queue.push(...neighbors(index, game.width, game.height));
  }
}

export function act(current: Game, action: Action): Game {
  const selected = current.cells[action.index];
  if (
    !Number.isInteger(action.index) ||
    !selected ||
    current.status === 'won' ||
    current.status === 'lost'
  )
    return current;
  if (
    action.type === 'flag' &&
    (selected.revealed ||
      (!selected.flagged && current.cells.filter((cell) => cell.flagged).length >= current.mines))
  )
    return current;
  if (action.type === 'reveal' && (selected.flagged || selected.revealed)) return current;
  const adjacent = neighbors(action.index, current.width, current.height);
  if (
    action.type === 'chord' &&
    (!selected.revealed ||
      selected.adjacent === 0 ||
      !adjacent.some((index) => !current.cells[index]?.revealed && !current.cells[index]?.flagged) ||
      adjacent.filter((index) => current.cells[index]?.flagged).length !== selected.adjacent)
  )
    return current;
  const game = {
    ...current,
    cells: current.cells.map((cell) => ({ ...cell })),
    moves: current.moves + 1,
  };
  const cell = game.cells[action.index];
  if (!cell) return current;
  if (action.type === 'flag') cell.flagged = !cell.flagged;
  else {
    if (game.status === 'ready') plant(game, action.index);
    for (const index of action.type === 'chord' ? adjacent : [action.index]) {
      reveal(game, index);
      if (game.status === 'lost') break;
    }
    if (game.status !== 'lost' && game.cells.every((item) => item.mine || item.revealed)) {
      game.status = 'won';
      game.cells.forEach((item) => {
        if (item.mine) item.flagged = true;
      });
    }
  }
  return game;
}

export function startSession(settings: Settings): Game {
  const game = createGame(settings.difficulty, settings.seed, settings.noGuess);
  return settings.opening === null ? game : act(game, { type: 'reveal', index: settings.opening });
}

export function advance(game: Game, elapsedMs: number): Game {
  if (game.status !== 'playing' || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return game;
  return { ...game, elapsedMs: game.elapsedMs + elapsedMs };
}

export function visibleCells(game: Game): VisibleCell[] {
  return game.cells.map((cell) => {
    if (game.status === 'lost' && cell.flagged && !cell.mine) return 'wrong-flag';
    if (cell.flagged) return 'flag';
    if (game.status === 'lost' && cell.mine) return 'mine';
    return cell.revealed ? cell.adjacent : 'covered';
  });
}

export function snapshot(game: Game): string {
  const visible = visibleCells(game).map((cell) =>
    typeof cell === 'number'
      ? cell === 0
        ? '·'
        : String(cell)
      : { covered: '□', flag: '⚑', mine: '*', 'wrong-flag': '×' }[cell],
  );
  return Array.from({ length: game.height }, (_, row) =>
    visible.slice(row * game.width, (row + 1) * game.width).join(' '),
  ).join('\n');
}

export function formatTime(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1_000);
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}
