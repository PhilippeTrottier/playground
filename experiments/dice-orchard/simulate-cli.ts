import { measure, odds } from './simulation.ts';

console.log('Exact next-pick bust odds:', odds);
for (const range of [{ start: 1, count: 3000 }, { start: 100001, count: 3000 }]) {
  console.log('Seed range:', range);
  for (const policy of ['cautious', 'bold', 'adaptive'] as const) {
    console.log(measure(range.start, range.count, policy));
  }
}
