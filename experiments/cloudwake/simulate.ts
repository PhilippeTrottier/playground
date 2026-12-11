import { act, createGame, gateCenter, gateSpark, stepSeconds, tick } from './core.ts';
import type { Game } from './core.ts';

export type Policy = 'center' | 'spark' | 'late' | 'level' | 'pulse' | 'never' | 'always';
/** Reads only the visible next hoop, glider position, and velocity. */
export function steer(game: Game, policy: Policy): boolean {
  if (policy === 'never') return false;
  if (policy === 'always') return true;
  if (policy === 'pulse') return game.time % .45 < .195;
  const gate = game.gates[game.passed] ?? game.gates.at(-1)!;
  const target = policy === 'level' ? 7 : policy === 'spark' ? gateSpark(gate, game.time) : gateCenter(gate, game.time);
  return game.altitude + game.velocity * (policy === 'late' ? 0 : .38) < target;
}
export function fly(seed: number, policy: Policy, reactionSeconds = .14): Game {
  const game = createGame(seed);
  act(game, 'launch');
  const interval = Math.max(1, Math.round(reactionSeconds / stepSeconds));
  for (let step = 0; step < 8000 && game.phase === 'flying'; step++) {
    if (step % interval === 0) act(game, steer(game, policy) ? 'press' : 'release');
    tick(game);
  }
  return game;
}
if (process.argv[1]?.endsWith('simulate.ts')) {
  for (const [policy, reactionSeconds] of [['center', .14], ['spark', .14], ['center', .35], ['spark', .35], ['late', .25], ['level', .14], ['pulse', .14], ['never', .14], ['always', .14]] as const) {
    const results = Array.from({ length: 200 }, (_, i) => fly(1000 + i, policy, reactionSeconds));
    const mean = (read: (game: Game) => number) => +(results.reduce((sum, game) => sum + read(game), 0) / results.length).toFixed(2);
    console.log(JSON.stringify({ policy, reactionSeconds, seeds: '1000–1199', runs: results.length,
      wins: results.filter((game) => game.phase === 'won').length,
      meanScore: mean(game => game.score), meanClears: mean(game => game.cleared),
      meanSparks: mean(game => game.sparks), meanHearts: mean(game => game.hearts),
      meanSeconds: mean(game => game.time),
    }));
  }
}
