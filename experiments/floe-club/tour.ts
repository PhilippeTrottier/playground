import type { Match, Rink, Shot } from './core.ts';
import { aimAt, ends, fresh, nextEnd, rink, settle, sideFor, throws, totals } from './core.ts';
import { choose, play } from './skip.ts';

type Plan = [string, (m: Match, r: Rink) => Shot, boolean?];
const plans: Plan[] = [
  ['Center', (_m, r) => aimAt(r.house)],
  ['Bend', (m, r) => aimAt(r.house, [0, 1, -1][m.turn % 3])],
  ['Tactics', m => choose(m, 12, false, 777)],
  ['Sweep', m => choose(m, 12, true, 777), true],
  ['Precision', m => choose(m, 5, true, 777), true],
];
for (const [name, plan, sweep] of plans) {
  const times = [];
  const cards = [];
  const results = { wins: 0, draws: 0, losses: 0 };
  for (let i = 1; i <= 12; i++) {
    let m = fresh(Math.imul(i, 0x91ae403b) >>> 0);
    let seconds = 0;
    while (m.end < ends) {
      const r = rink(m.seed, m.end);
      while (m.turn < throws) {
        const cpu = sideFor(m) === 1;
        const flight = play(r, m, cpu ? choose(m) : plan(m, r), !cpu && sweep);
        seconds += flight.elapsed / (cpu ? 2 : 1);
        m = settle(m, flight.result());
      }
      m = nextEnd(m);
    }
    const [a, b] = totals(m.card);
    results[a === b ? 'draws' : a > b ? 'wins' : 'losses']++;
    times.push(seconds);
    cards.push([a, b].join('-'));
  }
  times.sort((a, b) => a - b);
  console.log(name, results, [times[0]!, times[Math.floor(times.length / 2)]!, times.at(-1)!].map(Math.round), cards.join(' '));
}
