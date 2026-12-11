export interface Card { id: number; rank: number; suit: number }
export type Status = 'playing' | 'won' | 'stuck';
export interface Board {
  columns: Card[][];
  stock: Card[];
  waste: Card[];
  removed: number;
  chain: number;
  bestChain: number;
}
export interface Game extends Board {
  seed: number;
  status: Status;
  history: Board[];
}
export type Action = { type: 'play'; column: number } | { type: 'draw' } | { type: 'undo' };
export const suits = ['♠', '♥', '♣', '♦'];
const suitNames = ['spades', 'hearts', 'clubs', 'diamonds'];
export function rankName(rank: number): string {
  return rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank);
}
export function cardName(card: Card): string {
  return `${rankName(card.rank)} of ${suitNames[card.suit] ?? 'unknown suit'}`;
}
export function adjacent(a: number, b: number): boolean {
  const difference = Math.abs(a - b);
  return difference === 1 || difference === 12;
}
export function legalColumns(board: Board): number[] {
  const rank = board.waste.at(-1)?.rank;
  if (rank === undefined) return [];
  return board.columns.flatMap((column, index) => {
    const card = column.at(-1);
    return card && adjacent(card.rank, rank) ? [index] : [];
  });
}
function status(board: Board): Status {
  return board.removed === 35 ? 'won' : board.stock.length === 0 && legalColumns(board).length === 0 ? 'stuck' : 'playing';
}
export function createGame(input: number): Game {
  const seed = Number.isFinite(input) ? input >>> 0 : 1;
  let random = seed;
  const deck = Array.from({ length: 52 }, (_, id) => ({ id, rank: id % 13 + 1, suit: Math.floor(id / 13) }));
  for (let index = deck.length - 1; index > 0; index--) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    const target = Math.floor(random / 4294967296 * (index + 1));
    [deck[index], deck[target]] = [deck[target]!, deck[index]!];
  }
  const board: Board = {
    columns: Array.from({ length: 7 }, (_, column) => deck.slice(column * 5, column * 5 + 5)),
    stock: deck.slice(36), waste: [deck[35]!], removed: 0, chain: 0, bestChain: 0,
  };
  return { ...board, seed, history: [], status: status(board) };
}
function boardOnly(game: Game): Board {
  return { columns: game.columns, stock: game.stock, waste: game.waste, removed: game.removed, chain: game.chain, bestChain: game.bestChain };
}
export function act(game: Game, action: Action): Game {
  if (action.type === 'undo') {
    const previous = game.history.at(-1);
    return previous ? { ...game, ...previous, history: game.history.slice(0, -1), status: status(previous) } : game;
  }
  if (game.status !== 'playing') return game;
  const board = boardOnly(game);
  let next: Board;
  if (action.type === 'draw') {
    const card = game.stock.at(-1);
    if (!card) return game;
    next = { ...board, stock: game.stock.slice(0, -1), waste: [...game.waste, card], chain: 0 };
  } else {
    if (!Number.isInteger(action.column) || !legalColumns(game).includes(action.column)) return game;
    const card = game.columns[action.column]!.at(-1)!;
    const columns = game.columns.map((column, index) => index === action.column ? column.slice(0, -1) : column);
    const chain = game.chain + 1;
    next = { ...board, columns, waste: [...game.waste, card], removed: game.removed + 1, chain, bestChain: Math.max(chain, game.bestChain) };
  }
  return { ...game, ...next, history: [...game.history, board], status: status(next) };
}

// Bounded lookahead reads only the face-up tableau, never the hidden stock.
export function hint(game: Game, depth = 6): number | undefined {
  function chain(columns: Card[][], rank: number, remaining: number): number {
    if (remaining <= 0) return 0;
    let best = 0;
    for (let index = 0; index < columns.length; index++) {
      const card = columns[index]!.at(-1);
      if (!card || !adjacent(card.rank, rank)) continue;
      const next = columns.map((column, i) => i === index ? column.slice(0, -1) : column);
      best = Math.max(best, 1 + chain(next, card.rank, remaining - 1));
    }
    return best;
  }
  let best = -1;
  let choice: number | undefined;
  for (const index of legalColumns(game)) {
    const card = game.columns[index]!.at(-1)!;
    const columns = game.columns.map((column, i) => i === index ? column.slice(0, -1) : column);
    const score = chain(columns, card.rank, Math.max(0, Math.min(depth, 8) - 1)) + (5 - game.columns[index]!.length) * .001;
    if (score > best) { best = score; choice = index; }
  }
  return choice;
}
export function snapshot(game: Game): string {
  return `Deal ${game.seed}: ${game.status}; cleared ${game.removed}/35; stock ${game.stock.length}; discard ${cardName(game.waste.at(-1)!)}; columns ${game.columns.map((column) => column.map((card) => rankName(card.rank)).join(',') || 'empty').join(' | ')}`;
}
