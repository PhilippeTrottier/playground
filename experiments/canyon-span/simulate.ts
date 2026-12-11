import { cost, emptyDesign, evaluate, joints, loadFrame, members, siteFor } from './core.ts';
import type { Design, Site } from './core.ts';

export function truss(site: Site, side: 'upper' | 'lower' | 'both', material: 'steel' | 'timber' = 'steel'): Design {
  const nodes = joints(site);
  return members(site).map((bar) => {
    const a = nodes[bar.a]!; const b = nodes[bar.b]!;
    if (side === 'upper' && (a.y < 0 || b.y < 0) || side === 'lower' && (a.y > 0 || b.y > 0)) return null;
    const diagonal = Math.abs(a.x - b.x) <= 2 && (a.y === 0 || b.y === 0);
    const chord = a.y === b.y && Math.abs(a.x - b.x) === 2;
    return diagonal || chord ? material : null;
  });
}
function peak(site: Site, design: Design) { return Math.max(...Array.from({ length: 17 }, (_, i) => loadFrame(site, design, i / 16 * site.panels * 2).peak)); }
export function optimize(site: Site, initial: Design, order = 0): Design {
  let design = [...initial];
  if (peak(site, design) > .995) return design;
  const indices = design.map((_, i) => i).sort((a, b) => ((a * 17 + order * 13) % 31) - ((b * 17 + order * 13) % 31));
  for (let pass = 0; pass < 2; pass++) for (const index of indices) {
    if (!design[index]) continue;
    for (const material of [null, 'timber'] as const) {
      if (material === design[index]) continue;
      const candidate = [...design]; candidate[index] = material;
      if (cost(site, candidate) < cost(site, design) && peak(site, candidate) <= .985) { design = candidate; break; }
    }
  }
  return design;
}
export function alternatives(site: Site) {
  return (['upper', 'lower', 'both'] as const).flatMap((side) => [0, 1, 2].map((order) => ({ side, design: optimize(site, truss(site, side), order) })))
    .map((item) => ({ ...item, trial: evaluate(site, item.design), cost: cost(site, item.design) })).filter((item) => item.trial.failure === null).sort((a, b) => a.cost - b.cost);
}
if (process.argv[1]?.endsWith('simulate.ts')) {
  for (const seed of (process.argv.slice(2).length ? process.argv.slice(2).map(Number) : Array.from({ length: 8 }, (_, i) => i))) {
    const site = siteFor(seed); const designs = alternatives(site);
    console.log(JSON.stringify({ seed, name: site.name, budget: site.budget, bare: evaluate(site, emptyDesign(site)).failure, cheap: evaluate(site, truss(site, 'both', 'timber')).peak, alternatives: designs.map((item) => ({ side: item.side, cost: item.cost, peak: +item.trial.peak.toFixed(3) })), best: designs[0]?.design }));
  }
}
