export const duration = 100;
export const foods = ['Pea', 'Pork', 'Yam'];
export const sauces = ['Soy', 'Chili', 'Lime'];
export const steam = [6, 8, 10];
export const hot = 2.5;
export const scorch = 6;

export const nights = [
  { name: 'First light', goal: 65, tip: 'Match tickets. Tap a filling → lift hot → tap its sauce. Hit the coin goal for a stamp.' },
  { name: 'Orchid lane', goal: 80, tip: 'Yam takes 10s. With all baskets full, tap a filling to queue a refill.' },
  { name: 'The last tram', goal: 95, tip: 'Express tickets pay +3. These guests only wait 15 seconds.' },
  { name: 'Citrus pier', goal: 105, tip: 'Lime is here. Tour groups favor one filling at a time. Watch who’s next.' },
  { name: 'Ferry lights', goal: 110, tip: 'Ferries bring larger groups. Choose a refill to start as soon as you lift.' },
  { name: 'Night train', goal: 120, tip: 'Half the queue is in a hurry. Prioritize express tickets.' },
  { name: 'Lantern parade', goal: 125, tip: 'Groups change every 4 tickets. Regulars wait only 19s.' },
];

export interface Order {
  id: number;
  food: number;
  sauce: number;
  express: boolean;
  arrived: number;
  due: number;
  face: number;
}

export interface Basket { food: number; ready: number }
export interface Result {
  coins: number;
  sold: number;
  recovered: number;
  tips: number;
  express: number;
  missed: number;
  burnt: number;
  lost: number;
}
export interface Shift extends Result {
  seed: number;
  day: number;
  time: number;
  orders: Order[];
  next: number;
  pots: (Basket | null)[];
  plate: (Basket & { retry?: boolean }) | null;
  refill: number | null;
}

// Groups rotate through the menu in a different order each week.
export function tour(seed: number, day: number, id: number) {
  const size = [0, 0, 0, 5, 8, 6, 4][day]!;
  if (!size) return null;
  const index = Math.floor(id / size);
  const step = (seed + day) % 2 === 0 ? 1 : 2;
  return { food: (seed + day + step * index) % 3, left: size - id % size };
}

export function ticket(seed: number, day: number, id: number, arrived: number): Order {
  let n = (seed + day * 65537 + id * 1877) | 0;
  function roll() {
    n = (n + 0x6d2b79f5) | 0;
    let h = Math.imul(n ^ n >>> 15, n | 1);
    h ^= h + Math.imul(h ^ h >>> 7, h | 61);
    return ((h ^ h >>> 14) >>> 0) / 4294967296;
  }
  const group = tour(seed, day, id);
  const pick = roll();
  let food = Math.floor(pick * (day ? 3 : 2));
  if (group && pick < (day === 3 ? .56 : .75)) food = group.food;
  else if (group) food = (group.food + (pick < (day === 3 ? .78 : .875) ? 1 : 2)) % 3;
  if (!day && id === 1) food = 1 - ticket(seed, day, 0, 0).food;
  const sauce = Math.floor(roll() * (day < 3 ? 2 : 3));
  const express = day >= 2 && roll() < (day === 5 ? .5 : .3);
  const patience = express ? 15 : [34, 30, 28, 26, 24, 24, 19][day]!;
  return { food, sauce, express, arrived, due: arrived + patience, id, face: Math.floor(roll() * 6) };
}

export function open(seed: number, day: number): Shift {
  return {
    seed, day, time: 0, next: 4, pots: [null, null, null], plate: null, refill: null,
    orders: Array.from({ length: 4 }, (_, i) => ticket(seed, day, i, 0)),
    coins: 0, sold: 0, recovered: 0, tips: 0, express: 0, missed: 0, burnt: 0, lost: 0,
  };
}

export function result({ coins, sold, recovered, tips, express, missed, burnt, lost }: Shift): Result {
  return { coins, sold, recovered, tips, express, missed, burnt, lost };
}

export type Action = { kind: 'fill'; food: number; pot?: number }
  | { kind: 'lift'; pot: number } | { kind: 'serve'; sauce: number } | { kind: 'discard' };
export interface Reaction {
  kind: 'queue' | 'fill' | 'lift' | 'serve' | 'discard' | 'retry' | 'block' | 'ready' | 'burn' | 'miss';
  text: string;
  pot?: number;
  food?: number;
  seat?: number;
  reload?: number;
  coins?: number;
}

function replace(s: Shift, seat: number) {
  s.orders[seat] = ticket(s.seed, s.day, s.next++, s.time);
}

export function advance(s: Shift, delta: number): Reaction[] {
  const before = s.time;
  s.time = Math.min(duration, s.time + Math.max(0, delta));
  const cues: Reaction[] = [];
  s.pots.forEach((basket, pot) => {
    if (!basket) return;
    const { ready, food } = basket;
    if (before < ready && s.time >= ready) {
      cues.push({ kind: 'ready', text: foods[food] + ' is hot! Lift it.', pot });
    }
    if (before < ready + scorch && s.time >= ready + scorch) {
      s.burnt++;
      const cost = Math.min(3, s.coins);
      s.coins -= cost;
      s.lost += cost;
      cues.push({ kind: 'burn', text: 'Burnt' + (cost ? ' −' + cost : '') + '! Tap the dark basket to clear it.', pot });
    }
  });
  s.orders.forEach((o, i) => {
    if (s.time >= o.due) {
      s.missed++;
      replace(s, i);
      cues.push({ kind: 'miss', text: foods[o.food] + ' guest left. New order in seat ' + (i + 1) + '.', seat: i });
    }
  });
  return cues;
}

export function match(s: Shift, food: number, sauce: number) {
  return s.orders.filter(o => o.food === food && o.sauce === sauce).sort((a, b) => a.due - b.due)[0];
}

function freeBasket(s: Shift, pot: number, reaction: Reaction) {
  const food = s.refill;
  s.pots[pot] = food === null ? null : { food, ready: s.time + steam[food]! };
  if (food !== null) {
    reaction.reload = food;
    reaction.text += ' ' + foods[food] + ' refill started.';
    s.refill = null;
  }
  return reaction;
}

export function act(s: Shift, a: Action): Reaction {
  const block = (text: string): Reaction => ({ kind: 'block', text });
  if (s.time >= duration) return block('Service has ended.');
  switch (a.kind) {
    case 'fill': {
      const food = a.food;
      if (s.day === 0 && food === 2) return block('Yam arrives tomorrow.');
      const pot = a.pot ?? s.pots.indexOf(null);
      if (pot === -1 && a.pot === undefined) {
        s.refill = s.refill === food ? null : food;
        return { kind: 'queue', text: s.refill === null ? 'Refill cancelled.' : foods[food] + ' queued. Tap again to cancel.' };
      }
      if (pot < 0 || s.pots[pot] !== null) return block('Basket busy. Lift a hot bao first.');
      s.pots[pot] = { food, ready: s.time + steam[food]! };
      const text = !s.pots.includes(null) && !s.sold ? 'Full! Tap a filling to queue one refill.' : foods[food] + ' steaming in basket ' + (pot + 1) + '.';
      return { kind: 'fill', pot, food, text };
    }
    case 'lift': {
      const { pot } = a;
      const basket = s.pots[pot];
      if (!basket) return block('Choose a filling above to start cooking.');
      if (s.time < basket.ready) return block('Still steaming. Wait for Hot.');
      if (s.time >= basket.ready + scorch) {
        return freeBasket(s, pot, { kind: 'discard', pot, text: 'Basket cleared.' });
      }
      if (s.plate) return block('Sauce or discard your plated bao first.');
      s.plate = basket;
      return freeBasket(s, pot, { kind: 'lift', pot, food: basket.food, text: 'Sauce for ' + foods[basket.food] + '?' });
    }
    case 'serve': {
      if (!s.plate) return block('Lift a hot bao before adding sauce.');
      if (a.sauce === 2 && s.day < 3) return block('Lime arrives on night four.');
      const { food, ready, retry } = s.plate;
      const order = match(s, food, a.sauce);
      if (!order) {
        s.plate.retry = true;
        return { kind: 'retry', text: 'No ' + foods[food] + ' + ' + sauces[a.sauce] + ' ticket. Correct it for 1 coin.' };
      }
      const tip = !retry && s.time < ready + hot;
      const express = order.express && !retry;
      const price = retry ? 1 : 3 + (tip ? 2 : 0) + (express ? 3 : 0);
      if (retry) s.recovered++;
      s.coins += price;
      s.tips += Number(tip);
      s.express += Number(express);
      s.sold++;
      const seat = s.orders.indexOf(order);
      replace(s, seat);
      s.plate = null;
      return { kind: 'serve', seat, food, coins: price, text: '+' + price + (retry ? ' Corrected' : '') + (tip ? ' Hot' : '') + (express ? ' express' : '') + ' · ' + foods[food] + ' with ' + sauces[a.sauce] };
    }
    case 'discard':
      if (!s.plate) return block('Your plate is empty.');
      s.plate = null;
      return { kind: 'discard', text: 'Plate cleared.' };
  }
}

export const ribbons = ['Bronze', 'Silver', 'Gold'];
export function lastGoal(earned: number) {
  const tier = ribbons[earned - 4];
  return tier ? 'Stamp for ' + tier : 'Last stamp · Ribbon out of reach';
}

export const stamps = (history: Result[]) => history.filter((r, i) => r.coins >= nights[i]!.goal).length;
