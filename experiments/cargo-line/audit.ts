// Reproducible quality sample, not a claim about human enjoyment.
// node --import tsx experiments/cargo-line/audit.ts
import { generateContract } from './contracts.ts';
import { sources } from './core.ts';

const started = performance.now();
const contracts = Array.from({ length: 512 }, (_, index) => generateContract((0x9e3779b9 + index * 104729) >>> 0));
const range = (values: number[]) => [Math.min(...values), Math.max(...values)];
const families = Object.fromEntries([...new Set(contracts.map((contract) => contract.family))]
  .map((name) => [name, contracts.filter((contract) => contract.family === name).length]));
const delayChoices = { direct: 0, detour: 0 };
for (const { family, level } of contracts) {
  if (family !== 'Priority merge') continue;
  const bay = sources(level).find(({ tile }) => tile.label === '1')!;
  const cell = bay.cell + (bay.tile.direction === 'E' ? 2 : -2);
  if (level.solution[cell] === 0) delayChoices.direct++;
  else delayChoices.detour++;
}
console.log(JSON.stringify({
  sample: contracts.length, milliseconds: performance.now() - started, families,
  configurations: contracts.reduce((sum, contract) => sum + contract.quality.configurations, 0),
  solutions: range(contracts.map((contract) => contract.quality.solutions)),
  essentialJunctions: range(contracts.map((contract) => contract.quality.essentialJunctions)),
  peakTraffic: range(contracts.map((contract) => contract.quality.peakTraffic)),
  clearBeats: range(contracts.map((contract) => contract.quality.clearBeats)),
  switchPatterns: new Set(contracts.map(({ level }) => level.tiles.flatMap((tile) => tile?.kind === 'junction' ? [tile.alternating] : []).join(''))).size,
  cargoOrders: new Set(contracts.map(({ level }) => level.tiles.flatMap((tile) => tile?.kind === 'source' ? [tile.dispatches.map((item) => item.cargo).join('')] : []).join('/'))).size,
  priorityRouteChoices: delayChoices,
}, null, 2));
