import { act, createGame, stepSeconds, tick } from './core.ts';
import type { Game } from './core.ts';

export type Policy = 'center' | 'spark' | 'late' | 'never' | 'always';
/** Reads only the visible next hoop, glider position, and velocity. */
export function steer(game: Game, policy: Policy): boolean {
  if (policy === 'never') return false;
  if (policy === 'always') return true;
  const gate = game.gates[game.passed] ?? game.gates.at(-1)!;
  const target = policy === 'spark' ? gate.spark : gate.center;
  const lookAhead = policy === 'late' ? 0 : .52;
  return game.altitude + game.velocity * lookAhead < target;
}
export function fly(seed: number, policy: Policy, reactionSeconds = .1): Game {
  const game = createGame(seed);
  act(game, 'launch');
  const interval = Math.max(1, Math.round(reactionSeconds / stepSeconds));
  for (let step = 0; step < 6000 && game.phase === 'flying'; step++) {
    if (step % interval === 0) act(game, steer(game, policy) ? 'press' : 'release');
    tick(game);
  }
  return game;
}
if (process.argv[1]?.endsWith('simulate.ts')) {
  for (const policy of ['center', 'spark', 'late', 'never', 'always'] as const) {
    const results = Array.from({ length: 200 }, (_, i) => fly(1000 + i, policy, policy === 'late' ? .3 : .1));
    const scores = results.map((game) => game.score).sort((a, b) => a - b);
    console.log(JSON.stringify({ policy, seeds: '1000–1199', runs: results.length,
      wins: results.filter((game) => game.phase === 'won').length,
      meanScore: results.reduce((sum, game) => sum + game.score, 0) / results.length,
      scoreRange: [scores[0], scores.at(-1)],
      meanSparks: results.reduce((sum, game) => sum + game.sparks, 0) / results.length,
      meanHearts: results.reduce((sum, game) => sum + game.hearts, 0) / results.length,
      meanSeconds: results.reduce((sum, game) => sum + game.time, 0) / results.length,
    }));
  }
  for (const policy of ['center', 'spark'] as const) {
    const results = Array.from({ length: 200 }, (_, i) => fly(1000 + i, policy, .4));
    console.log(JSON.stringify({ policy, reactionSeconds: .4, runs: 200,
      wins: results.filter((game) => game.phase === 'won').length,
      meanHearts: results.reduce((sum, game) => sum + game.hearts, 0) / 200,
      meanSparks: results.reduce((sum, game) => sum + game.sparks, 0) / 200,
      meanScore: results.reduce((sum, game) => sum + game.score, 0) / 200,
    }));
  }
}
