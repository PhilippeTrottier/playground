import { act, createGame, hint, legalColumns, snapshot } from './core.ts';
import type { Game } from './core.ts';

export function play(seed: number, policy: 'first' | 'lookahead'): Game {
  let game = createGame(seed);
  for (let move = 0; move < 52 && game.status === 'playing'; move++) {
    const column = policy === 'lookahead' ? hint(game) : legalColumns(game)[0];
    game = act(game, column === undefined ? { type: 'draw' } : { type: 'play', column });
  }
  return game;
}

for (const policy of ['first', 'lookahead'] as const) {
  for (const start of [1, 1001]) {
    const games = Array.from({ length: 300 }, (_, offset) => play(start + offset, policy));
    const removed = games.map((game) => game.removed).sort((a, b) => a - b);
    console.log(JSON.stringify({
      policy, seeds: `${start}–${start + 299}`, deals: games.length,
      wins: games.filter((game) => game.status === 'won').length,
      averageCleared: +(removed.reduce((sum, count) => sum + count, 0) / games.length).toFixed(2),
      min: removed[0], median: removed[150], max: removed.at(-1),
      averageActions: +(games.reduce((sum, game) => sum + game.history.length, 0) / games.length).toFixed(2),
      longestChain: Math.max(...games.map((game) => game.bestChain)),
    }));
    console.log('Representative clear:', games.find((game) => game.status === 'won')?.seed);
  }
}
console.log(snapshot(play(31, 'lookahead')));
