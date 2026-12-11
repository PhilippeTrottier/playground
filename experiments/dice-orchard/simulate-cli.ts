import { measure, orderDecisions } from './simulation.ts';
for (const range of [{ start: 1, count: 3000 }, { start: 100001, count: 3000 }]) {
  console.log('Seed range:', range);
  for (const policy of ['first-roll', 'chase', 'combinations', 'market'] as const) console.log(measure(range.start, range.count, policy));
}
console.log('Order sensitivity on every safe first-roll multiset:', orderDecisions());
