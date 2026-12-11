import { simulate } from './simulation.ts';
import { snapshot } from './core.ts';
import type { Difficulty } from './core.ts';

const requestedSeed = process.argv[2];
if (requestedSeed !== undefined) {
  if (!/^\d+$/.test(requestedSeed) || Number(requestedSeed) > 4_294_967_295)
    throw new Error('Provide an integer seed from 0 to 4294967295.');
  const { game, guesses, trace } = simulate('meadow', Number(requestedSeed));
  console.log(
    `Seed ${game.seed}: ${game.status}, ${trace.length} policy actions, ${guesses} guesses\n${snapshot(game)}`,
  );
} else {
  const rows = [];
  for (const difficulty of ['meadow', 'hillside', 'mountain'] as Difficulty[]) {
    for (const start of [1, 1001]) {
      const results = Array.from({ length: 100 }, (_, index) =>
        simulate(difficulty, start + index),
      );
      const unfinished = results.filter(
        ({ game }) => game.status === 'playing' || game.status === 'ready',
      ).length;
      rows.push({
        difficulty,
        seeds: `${start}–${start + 99}`,
        wins: results.filter(({ game }) => game.status === 'won').length,
        losses: results.filter(({ game }) => game.status === 'lost').length,
        unfinished,
        meanGuesses: (
          results.reduce((sum, result) => sum + result.guesses, 0) / results.length
        ).toFixed(2),
      });
      if (unfinished) process.exitCode = 1;
    }
  }
  console.table(rows);
  console.log(
    'Simple visible-information policy, center opening, deterministic tie-breaking. These are policy outcomes, not human difficulty ratings or no-guess guarantees.',
  );
}
