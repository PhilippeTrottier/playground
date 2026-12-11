import { act, createGame, pads, runWave, snapshot, towerKinds } from './core.ts';
import type { Game, TowerKind } from './core.ts';

export interface Purchase { pad: number; kind: TowerKind; upgrade?: boolean }
export function campaign(plan: Purchase[]): Game {
  const game = createGame();
  let next = 0;
  while (game.phase === 'build') {
    while (next < plan.length) {
      const purchase = plan[next]!;
      if (!act(game, purchase.upgrade ? { type: 'upgrade', pad: purchase.pad } : { type: 'build', pad: purchase.pad, kind: purchase.kind })) break;
      next++;
    }
    act(game, { type: 'launch' }); runWave(game);
  }
  return game;
}
export const mixedPlan: Purchase[] = [
  { pad: 1, kind: 'ember' }, { pad: 3, kind: 'prism' },
  { pad: 6, kind: 'tide' }, { pad: 1, kind: 'ember', upgrade: true },
  { pad: 3, kind: 'prism', upgrade: true }, { pad: 6, kind: 'tide', upgrade: true },
  { pad: 4, kind: 'ember' }, { pad: 4, kind: 'ember', upgrade: true },
  { pad: 2, kind: 'prism' }, { pad: 2, kind: 'prism', upgrade: true },
  { pad: 5, kind: 'ember' }, { pad: 5, kind: 'ember', upgrade: true },
];
export function monoPlan(kind: TowerKind, order: number[]): Purchase[] {
  return order.flatMap((pad) => [{ pad, kind }, { pad, kind, upgrade: true }]);
}
if (process.argv[1]?.endsWith('simulate.ts')) {
  const plans = {
    'mixed bends': mixedPlan,
    'Ember bends': monoPlan('ember', [1, 3, 6, 2, 4, 5, 0, 7]),
    'Prism bends': monoPlan('prism', [1, 3, 6, 2, 4, 5, 0, 7]),
    'Tide bends': monoPlan('tide', [1, 3, 6, 2, 4, 5, 0, 7]),
    'edge-first Ember': monoPlan('ember', [7, 0, 5, 4, 2, 6, 3, 1]),
  };
  for (const [name, plan] of Object.entries(plans)) console.log(name, JSON.stringify(snapshot(campaign(plan))));
  // Placement-only comparison uses every pair affordable on night one.
  const comparisons: { build: string; kills: number; hearts: number }[] = [];
  for (let a = 0; a < pads.length; a++) for (let b = a + 1; b < pads.length; b++) {
    for (const first of Object.keys(towerKinds) as TowerKind[]) for (const second of Object.keys(towerKinds) as TowerKind[]) {
      if (towerKinds[first].cost + towerKinds[second].cost > 110) continue;
      const game = createGame(); act(game, { type: 'build', pad: a, kind: first }); act(game, { type: 'build', pad: b, kind: second });
      act(game, { type: 'launch' }); runWave(game);
      comparisons.push({ build: `${pads[a]!.name}:${first} ${pads[b]!.name}:${second}`, kills: game.kills, hearts: game.hearts });
    }
  }
  console.log('Opening pairs', JSON.stringify({ count: comparisons.length, perfect: comparisons.filter((r) => r.hearts === 10).length, survive: comparisons.filter((r) => r.hearts > 0).length, minKills: Math.min(...comparisons.map((r) => r.kills)), maxKills: Math.max(...comparisons.map((r) => r.kills)) }));
}
