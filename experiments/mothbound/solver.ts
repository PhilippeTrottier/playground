import { fly, key, type Board, type Position } from './core.ts';

// Bounded breadth-first search, also used as an optional rescue in the game.
// Never infer that a puzzle is impossible just because the budget was reached.
export function route(board: Board, from: Position, limit = 75_000) {
  const queue = [from];
  const parents = [-1];
  const moves = [-1];
  const seen = new Set([key(from)]);
  for (let i = 0; i < queue.length; i++) {
    const state = queue[i]!;
    if (state.lit === board.all) {
      const steps = [];
      for (let j = i; j > 0; j = parents[j]!) steps.push(moves[j]!);
      return { steps: steps.reverse(), visited: i + 1 };
    }
    for (let m = 0; m < state.moths.length * 4; m++) {
      const next = fly(board, state, m);
      if (typeof next === 'string') continue;
      const id = key(next);
      if (seen.has(id)) continue;
      seen.add(id);
      if (seen.size > limit) return 'limit';
      queue.push(next);
      parents.push(i);
      moves.push(m);
    }
  }
  return 'stuck';
}
