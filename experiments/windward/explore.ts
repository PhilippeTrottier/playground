// Optional exhaustive design study. No answers are shown in the game.
// Run: node --import tsx experiments/windward/explore.ts [weather seed]
import { aligned, cost, createGame, forecast, siteFor, sites } from './core.ts';
import type { Floor, Piece } from './core.ts';

const seed = Number(process.argv[2] ?? 0);
const choices: Piece[] = ['open', 'truss', 'collar'];
for (let index = 0; index < sites.length; index++) {
  const game = createGame(index, seed);
  const site = siteFor(game);
  let candidates = 0; let safe = 0; let minCost = Infinity;
  let best: Floor[] = []; let bestPeak = Infinity;
  const materialSets = new Set<string>(); const silhouettes = new Set<string>();
  const target = Math.round(site.reach / .42);
  function search(floor: number, spent: number, lean: number) {
    if (spent + game.floors.length - floor > site.budget || Math.abs(target - lean) > game.floors.length - floor) return;
    if (floor === game.floors.length) {
      if (!aligned(game)) return;
      candidates++;
      const report = forecast(game);
      if (!report.safe) return;
      safe++; materialSets.add(game.floors.map((item) => item.piece).join(',')); silhouettes.add(game.floors.map((item) => item.shift).join(','));
      if (spent < minCost || (spent === minCost && report.peak < bestPeak)) { minCost = cost(game.floors); bestPeak = report.peak; best = game.floors.map((item) => ({ ...item })); }
      return;
    }
    for (const piece of choices) for (let shift = -1; shift <= 1; shift++) {
      game.floors[floor] = { piece, shift };
      search(floor + 1, spent + (piece === 'open' ? 1 : piece === 'truss' ? 2 : 3), lean + shift);
    }
  }
  search(0, 0, 0);
  console.log(JSON.stringify({ seed, site: index, name: site.name, candidates, safe, materials: materialSets.size, silhouettes: silhouettes.size, minCost, bestPeak, best }));
}
