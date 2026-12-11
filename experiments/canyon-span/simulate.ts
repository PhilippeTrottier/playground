import { cost, emptyDesign, evaluate, members, sites } from './core.ts';
import { solutions } from './scenarios.ts';

// Run: node --experimental-strip-types experiments/canyon-span/simulate.ts
for (const [i, site] of sites.entries()) {
  const policies = {
    'bare deck': emptyDesign(site),
    'cheap triangles': members(site).map((m) => m.name.includes('upright') ? null : 'timber' as const),
    'targeted reinforcement': solutions[i]!,
    'all steel': members(site).map(() => 'steel' as const),
  };
  for (const [policy, design] of Object.entries(policies)) {
    const trial = evaluate(site, design); const price = cost(site, design);
    console.log(JSON.stringify({ site: site.name, policy, cost: price, budget: site.budget, peak: Number(trial.peak.toFixed(3)), outcome: price > site.budget ? 'over budget' : trial.failure === null ? 'crossed' : 'failed', failureAt: trial.failure === null ? null : trial.failure / 80 }));
  }
}
