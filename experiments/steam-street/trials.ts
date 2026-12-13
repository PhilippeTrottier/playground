import { act, advance, duration, hot, nights, open, result, scorch, steam, ticket, type Action, type Shift } from './core.ts';

export const styles = ['single', 'cycle', 'oldest', 'rush', 'plan', 'one basket'] as const;
export type Style = typeof styles[number];

// All decisions use the current counter, including the single advertised next ticket.
export function choose(s: Shift, style: Style, step: number): Action | null {
  const { plate, pots, time } = s;
  const queue = [...s.orders].sort((a, b) => style === 'rush' || style === 'plan'
    ? Number(b.express) - Number(a.express) || a.due - b.due
    : a.due - b.due);
  if (plate) {
    const order = queue.find(o => o.food === plate.food);
    return order ? { kind: 'serve', sauce: order.sauce } : { kind: 'discard' };
  }
  const ready = pots.map((p, i) => ({ p, i })).filter(({ p }) => p && p.ready <= time);
  if (style === 'plan') ready.sort((a, b) =>
    Number(b.p!.ready + hot > time) - Number(a.p!.ready + hot > time) || a.p!.ready - b.p!.ready);
  const lift = ready.find(({ p }) => p!.ready + scorch <= time || queue.some(o => o.food === p!.food));
  if (lift) return { kind: 'lift', pot: lift.i };
  if (pots.includes(null) && (style !== 'one basket' || !pots.some(Boolean))) {
    if (style === 'single') return { kind: 'fill', food: 0 };
    if (style === 'cycle') return { kind: 'fill', food: step % (s.day ? 3 : 2) };
    if (style === 'plan') queue.push(ticket(s.seed, s.day, s.next, time));
    for (const p of pots) {
      if (!p) continue;
      const idx = queue.findIndex(o => o.food === p.food);
      if (idx >= 0) queue.splice(idx, 1);
    }
    const target = queue.find(o => style === 'oldest' || o.due > time + steam[o.food]! + 1);
    if (target) return { kind: 'fill', food: target.food };
  }
  return null;
}

export function play(seed: number, style: Style, interval = .8) {
  return nights.map((_, day) => {
    const s = open(seed, day);
    let step = 0;
    while (s.time < duration) {
      const action = choose(s, style, step);
      if (action) {
        act(s, action);
        if (action.kind === 'fill') step++;
      }
      advance(s, interval);
    }
    return result(s);
  });
}
