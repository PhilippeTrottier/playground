import { act, createGame, crowCount, currentOrder, DAYS, GOAL, ORDERS, ROLLS, scoreHand, total } from './core.ts';
import type { Face, Game, Order } from './core.ts';
export type Policy = 'first-roll' | 'chase' | 'combinations' | 'market';
type Counts = [number, number, number, number];
const faces: Face[] = ['apple', 'pear', 'plum', 'crow'];
const cache = new Map<string, { value: number; hold: Counts | null }>();
function toDice(counts: Counts): Face[] { return counts.flatMap((count, i) => Array<Face>(count).fill(faces[i]!)); }
function countsOf(dice: Face[]): Counts { return faces.map(face => dice.filter(die => die === face).length) as Counts; }
const factorial = [1, 1, 2, 6, 24, 120];
const outcomes = Array.from({ length: 6 }, (_, n) => {
  const result: { counts: Counts; chance: number }[] = [];
  for (let a = 0; a <= n; a++) for (let p = 0; p <= n - a; p++) for (let l = 0; l <= n - a - p; l++) {
    const c = n - a - p - l;
    result.push({ counts: [a, p, l, c], chance: factorial[n]! / (factorial[a]! * factorial[p]! * factorial[l]! * factorial[c]!) * (1 / 3) ** (a + p) * (1 / 6) ** (l + c) });
  }
  return result;
});
/** Exact expected-score policy, with visible faces/order and independent future dice only. */
function best(counts: Counts, remaining: number, order: Order, ordersMatter: boolean): { value: number; hold: Counts | null } {
  const key = `${counts.join(',')}/${remaining}/${ordersMatter ? order.id : '-'}`;
  const cached = cache.get(key); if (cached) return cached;
  if (counts[3] >= 3) return { value: 0, hold: null };
  const hand = scoreHand(toDice(counts), order);
  let result: { value: number; hold: Counts | null } = { value: hand.total - (ordersMatter ? 0 : hand.order), hold: null };
  if (remaining > 0) for (let a = 0; a <= counts[0]; a++) for (let p = 0; p <= counts[1]; p++) for (let l = 0; l <= counts[2]; l++) {
    const n = 5 - counts[3] - a - p - l; if (!n) continue;
    let value = 0;
    for (const out of outcomes[n]!) {
      const next: Counts = [a + out.counts[0], p + out.counts[1], l + out.counts[2], counts[3] + out.counts[3]];
      value += out.chance * best(next, remaining - 1, order, ordersMatter).value;
    }
    if (value > result.value + 1e-9) result = { value, hold: [a, p, l, counts[3]] };
  }
  cache.set(key, result); return result;
}
export function choose(game: Game, policy: Policy): Counts | 'bank' {
  if (policy === 'first-roll') return 'bank';
  const counts = countsOf(game.dice);
  if (policy === 'chase') {
    if (crowCount(game) === 2 || Math.max(...counts.slice(0, 3)) >= 4) return 'bank';
    const target = counts.slice(0, 3).lastIndexOf(Math.max(...counts.slice(0, 3)));
    return counts.map((n, i) => i === target || i === 3 ? n : 0) as Counts;
  }
  return best(counts, ROLLS - game.rolls, currentOrder(game), policy === 'market').hold ?? 'bank';
}
export function simulate(seed: number, policy: Policy): Game {
  let game = createGame(seed);
  for (let actions = 0; game.status !== 'finished'; actions++) {
    if (actions > DAYS * 8) throw new Error('Season did not terminate');
    if (game.status === 'day-over') game = act(game, { type: 'next' });
    else if (!game.rolls) game = act(game, { type: 'roll' });
    else {
      const choice = choose(game, policy);
      if (choice === 'bank') game = act(game, { type: 'bank' });
      else {
        const remaining = [...choice];
        for (let index = 0; index < game.dice.length; index++) {
          const face = game.dice[index]!; const type = faces.indexOf(face);
          const held = remaining[type]! > 0; remaining[type]!--;
          if (face !== 'crow' && !!game.held[index] !== held) game = act(game, { type: 'hold', index });
        }
        game = act(game, { type: 'roll' });
      }
    }
  }
  return game;
}
export function measure(start: number, count: number, policy: Policy) {
  const scores: number[] = []; let busts = 0; let rolls = 0; let orders = 0;
  for (let seed = start; seed < start + count; seed++) {
    const game = simulate(seed, policy); scores.push(total(game));
    busts += game.results.filter(day => day.reason === 'crows').length;
    orders += game.results.filter(day => day.order).length;
    rolls += game.results.reduce((sum, day) => sum + day.rolls, 0);
  }
  scores.sort((a,b) => a-b);
  return { policy, seeds: count, mean: scores.reduce((a,b) => a+b,0) / count,
    p10: scores[Math.floor(count * .1)], median: scores[Math.floor(count * .5)], p90: scores[Math.floor(count * .9)],
    min: scores[0], max: scores.at(-1), winRate: scores.filter(score => score >= GOAL).length / count,
    bustRate: busts / (count * DAYS), rollsPerSeason: rolls / count, ordersPerSeason: orders / count };
}
export function orderDecisions() {
  let compared = 0; let different = 0;
  for (const out of outcomes[5]!) {
    if (out.counts[3] >= 3) continue;
    for (const order of ORDERS) {
      compared++;
      if (JSON.stringify(best(out.counts, 3, order, true).hold) !== JSON.stringify(best(out.counts, 3, order, false).hold)) different++;
    }
  }
  return { compared, different, fraction: different / compared };
}
