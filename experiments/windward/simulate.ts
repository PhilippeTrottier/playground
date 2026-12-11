// Reproducible exploratory design-space sample, not a model of human difficulty.
// Run: node --experimental-strip-types experiments/windward/simulate.ts
import { aligned, cost, createGame, forecast, siteFor, sites } from './core.ts';
import type { Piece } from './core.ts';

let seed = 751;
function random(): number {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const choices: Piece[] = ['open', 'truss', 'collar'];
for (let site = 0; site < sites.length; site++) {
  let affordable = 0;
  let safe = 0;
  let lowestCost = Infinity;
  for (let trial = 0; trial < 60_000; trial++) {
    const game = createGame(site);
    game.floors = game.floors.map(() => ({
      piece: choices[Math.floor(random() * choices.length)]!,
      shift: Math.floor(random() * 3) - 1,
    }));
    const bolts = cost(game.floors);
    if (bolts > siteFor(game).budget || !aligned(game)) continue;
    affordable++;
    if (forecast(game).safe) {
      safe++;
      lowestCost = Math.min(lowestCost, bolts);
    }
  }
  console.log(JSON.stringify({
    site: sites[site]!.name, candidates: 60_000, affordable, safe,
    safePercentOfAffordableAligned: Number((safe / affordable * 100).toFixed(2)),
    lowestCostObserved: Number.isFinite(lowestCost) ? lowestCost : null,
    unmodifiedPeakPercent: Math.round(forecast(createGame(site)).peak * 100),
  }));
}
