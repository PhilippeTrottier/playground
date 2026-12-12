import { act, advance, createGame, neighbors, visibleCells } from './core.ts';
import type { Action, Difficulty, VisibleCell } from './core.ts';

/** A deliberately small policy. It receives only information available to a player. */
export function chooseAction(
  board: VisibleCell[],
  width: number,
  height: number,
): { action: Action; guess: boolean } | null {
  const risks = new Map<number, number[]>();
  for (const [index, cell] of board.entries()) {
    if (typeof cell !== 'number') continue;
    const adjacent = neighbors(index, width, height);
    const covered = adjacent.filter((neighbor) => board[neighbor] === 'covered');
    if (!covered.length) continue;
    const remaining = cell - adjacent.filter((neighbor) => board[neighbor] === 'flag').length;
    if (remaining === 0)
      return { action: { type: 'reveal', index: covered[0] ?? 0 }, guess: false };
    if (remaining === covered.length)
      return { action: { type: 'flag', index: covered[0] ?? 0 }, guess: false };
    for (const neighbor of covered)
      risks.set(neighbor, [...(risks.get(neighbor) ?? []), remaining / covered.length]);
  }
  const unknown = board.flatMap((cell, index) => (cell === 'covered' ? [index] : []));
  if (!unknown.length) return null;
  const risk = (index: number) => {
    const estimates = risks.get(index);
    return estimates ? Math.max(...estimates) : 0.22;
  };
  unknown.sort((a, b) => risk(a) - risk(b) || a - b);
  return { action: { type: 'reveal', index: unknown[0] ?? 0 }, guess: true };
}

// Independent replay check for the screened boards. When the simple
// policy runs out, bound the shared mine count from both clues. Use
// only the visible board, including its flags and the total mine count.
export function compareAction(board: VisibleCell[], width: number, mines: number): Action | null {
  const height = board.length / width;
  if (board.filter((cell) => cell === 'flag').length === mines) {
    const index = board.indexOf('covered');
    return index < 0 ? null : { type: 'reveal', index };
  }
  const groups = board.flatMap((cell, index) => {
    if (typeof cell !== 'number' || cell === 0) return [];
    const adjacent = neighbors(index, width, height);
    const cells = new Set(adjacent.filter((i) => board[i] === 'covered'));
    const count = cell - adjacent.filter((i) => board[i] === 'flag').length;
    return cells.size ? [{ cells, count }] : [];
  });
  for (const a of groups) {
    for (const b of groups) {
      if (a === b) continue;
      const unique = [...a.cells].filter((i) => !b.cells.has(i));
      const first = unique[0];
      if (first === undefined) continue;
      const overlap = a.cells.size - unique.length;
      const atLeast = Math.max(0, b.count - (b.cells.size - overlap));
      const atMost = Math.min(overlap, b.count);
      if (atLeast === a.count) return { type: 'reveal', index: first };
      if (a.count - atMost === unique.length) return { type: 'flag', index: first };
    }
  }
  return null;
}

export function simulate(difficulty: Difficulty, seed: number, noGuess = false) {
  let game = createGame(difficulty, seed, noGuess);
  game = act(game, {
    type: 'reveal',
    index: Math.floor(game.height / 2) * game.width + Math.floor(game.width / 2),
  });
  const trace: Action[] = [];
  let guesses = 0;
  let deductions = 0;
  while (game.status === 'playing' && trace.length < game.cells.length * 3) {
    const board = visibleCells(game);
    const next = chooseAction(board, game.width, game.height);
    if (!next) break;
    const deduction = noGuess && next.guess ? compareAction(board, game.width, game.mines) : null;
    if (deduction) deductions++;
    else if (next.guess) guesses++;
    const action = deduction ?? next.action;
    trace.push(action);
    const updated = act(game, action);
    if (updated === game) break;
    game = advance(updated, 250);
  }
  return { game, guesses, deductions, trace };
}
