// Optional design review: node --import tsx experiments/ricochet-workshop/calibrate.ts [validation]
import { createGame, fire, LAUNCH, traceShot } from './core.ts';
import type { Room } from './core.ts';
import { difficulties, evaluateRoom, generateRoom } from './rooms.ts';

type Policy = 'fixed' | 'direct' | 'search';
function play(room: Room, policy: Policy): boolean {
  let game = createGame(room);
  while (game.status === 'ready') {
    let angle = -115;
    if (policy === 'direct') {
      const target = room.targets.filter((item) => game.remaining.includes(item.id))
        .sort((left, right) => Math.hypot(left.x - LAUNCH.x, left.y - LAUNCH.y) - Math.hypot(right.x - LAUNCH.x, right.y - LAUNCH.y))[0]!;
      angle = Math.round(Math.atan2(target.y - LAUNCH.y, target.x - LAUNCH.x) * 180 / Math.PI * 4) / 4;
    } else if (policy === 'search') {
      let best = -1;
      for (let candidate = -165; candidate <= -15; candidate += 0.25) {
        const hits = traceShot(room, candidate, game.remaining).hits.length;
        if (hits > best) { best = hits; angle = candidate; }
      }
    }
    game = fire(game, angle);
  }
  return game.status === 'cleared';
}

const validation = process.argv[2] === 'validation';
const seeds = Array.from({ length: 30 }, (_, index) => validation ? 811001 + index * 7919 : 201701 + index * 971);
const range = (values: number[]) => ({ min: Math.min(...values), mean: values.reduce((sum, value) => sum + value, 0) / values.length, max: Math.max(...values) });
for (const difficulty of difficulties) {
  const results = seeds.map((seed) => {
    const started = performance.now();
    const room = generateRoom({ seed, difficulty });
    const quality = evaluateRoom(room);
    if (quality.solution.reduce(fire, createGame(room)).status !== 'cleared') throw new Error(`Unsolved ${difficulty} #${seed}`);
    return {
      family: room.name, composition: JSON.stringify(room.targets),
      generationMs: performance.now() - started, randomWin: quality.randomWin, patterns: quality.patterns.length,
      robustPairs: quality.robustPairs, minimumTargetAngles: Math.min(...quality.targetWindows),
      strandedChains: quality.strandedChains,
      fixed: play(room, 'fixed'), direct: play(room, 'direct'), search: play(room, 'search'),
    };
  });
  console.log(JSON.stringify({
    set: validation ? 'validation' : 'calibration', difficulty, samples: results.length,
    seeds: { first: seeds[0], step: validation ? 7919 : 971 },
    distinctCompositions: new Set(results.map((item) => item.composition)).size,
    families: Object.fromEntries([...new Set(results.map((item) => item.family))].map((family) => [family, results.filter((item) => item.family === family).length])),
    randomWin: range(results.map((item) => item.randomWin)), patterns: range(results.map((item) => item.patterns)),
    robustPairs: range(results.map((item) => item.robustPairs)), minimumTargetAngles: range(results.map((item) => item.minimumTargetAngles)),
    strandedChains: range(results.map((item) => item.strandedChains)),
    generationMs: range(results.map((item) => item.generationMs)),
    wins: { fixed: results.filter((item) => item.fixed).length, direct: results.filter((item) => item.direct).length, search: results.filter((item) => item.search).length },
  }));
}
