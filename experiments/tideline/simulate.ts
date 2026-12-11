import { act, dock, initializePhysics, obstacles, Run, sentries, stepSeconds } from './core.ts';
import type { Position } from './core.ts';

/** A route planner using only the fixed map and visible patrol positions. */
export function pathTo(start: Position, goal: Position): Position[] {
  const from = { x: Math.round(start.x), z: Math.round(start.z) };
  const to = { x: Math.round(goal.x), z: Math.round(goal.z) };
  const key = (p: Position) => `${p.x},${p.z}`;
  const queue = [from];
  const previous = new Map<string, Position | null>([[key(from), null]]);
  for (let index = 0; index < queue.length; index++) {
    const point = queue[index]!;
    if (point.x === to.x && point.z === to.z) {
      const path: Position[] = [];
      let current: Position | null = point;
      while (current) { path.unshift(current); current = previous.get(key(current)) ?? null; }
      return path.slice(1);
    }
    const neighbors = [{ x: point.x + 1, z: point.z }, { x: point.x - 1, z: point.z }, { x: point.x, z: point.z + 1 }, { x: point.x, z: point.z - 1 }];
    neighbors.sort((a, b) => Math.hypot(a.x - to.x, a.z - to.z) - Math.hypot(b.x - to.x, b.z - to.z));
    for (const neighbor of neighbors) {
      if (Math.abs(neighbor.x) > 11 || Math.abs(neighbor.z) > 10 || previous.has(key(neighbor))) continue;
      if (obstacles.some((block) => Math.abs(neighbor.x - block.x) < block.width / 2 + .6 && Math.abs(neighbor.z - block.z) < block.depth / 2 + .6)) continue;
      previous.set(key(neighbor), point); queue.push(neighbor);
    }
  }
  throw new Error('No route');
}

export function recover(seed: number, policy: 'short' | 'full' | 'reckless' = 'full') {
  const run = new Run(seed);
  try {
    const game = run.game; act(game, 'start');
    const order = policy === 'short' ? [0, 2, 4] : [0, 2, 4, 3, 1];
    let steps = 0;
    for (const goal of [...order.map((i) => game.cores[i]!), dock]) {
      const path = pathTo({ x: game.x, z: game.z }, goal);
      for (const target of path) {
        while (game.phase === 'playing' && Math.hypot(target.x - game.x, target.z - game.z) > .18 && steps < 4000) {
          const dx = target.x - game.x; const dz = target.z - game.z;
          const distance = Math.hypot(dx, dz);
          const danger = sentries(game.time + .16, seed).some((sentry) => Math.hypot(sentry.x - game.x, sentry.z - game.z) < 2.1);
          // Use the visible movement to boost through a threat; never inspect future random data.
          run.step({ x: dx / distance * Math.min(1, distance * 3), z: dz / distance * Math.min(1, distance * 3), boost: policy !== 'reckless' && danger });
          steps++;
        }
        if (game.phase !== 'playing' || steps >= 4000) break;
      }
      if (game.phase !== 'playing' || steps >= 4000) break;
    }
    // Finish using real time if the route failed to extract, rather than inventing an outcome.
    while (game.phase === 'playing' && steps * stepSeconds < 66) { run.step(); steps++; }
    return { ...game, cores: game.cores.map((core) => ({ ...core })) };
  } finally { run.dispose(); }
}

// Standalone evidence, deliberately separate from the browser bundle.
if (typeof process !== 'undefined' && process.argv[1]?.replaceAll('\\', '/').endsWith('/simulate.ts')) {
  await initializePhysics();
  for (const policy of ['short', 'full', 'reckless'] as const) {
    const runs = Array.from({ length: 100 }, (_, index) => recover(9100 + index, policy));
    const average = (key: 'hull' | 'time' | 'score') => runs.reduce((sum, game) => sum + game[key], 0) / runs.length;
    console.log(JSON.stringify({ policy, seeds: '9100–9199', runs: runs.length, extractions: runs.filter((game) => game.phase === 'won').length,
      meanHull: average('hull'), meanTime: average('time'), meanScore: average('score'),
      timeRange: [Math.min(...runs.map((game) => game.time)), Math.max(...runs.map((game) => game.time))],
    }));
  }
}
