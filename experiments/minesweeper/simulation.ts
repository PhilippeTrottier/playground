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

export function simulate(difficulty: Difficulty, seed: number) {
  let game = createGame(difficulty, seed);
  game = act(game, {
    type: 'reveal',
    index: Math.floor(game.height / 2) * game.width + Math.floor(game.width / 2),
  });
  const trace: Action[] = [];
  let guesses = 0;
  while (game.status === 'playing' && trace.length < game.cells.length * 3) {
    const next = chooseAction(visibleCells(game), game.width, game.height);
    if (!next) break;
    if (next.guess) guesses++;
    trace.push(next.action);
    const updated = act(game, next.action);
    if (updated === game) break;
    game = advance(updated, 250);
  }
  return { game, guesses, trace };
}
