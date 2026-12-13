export const duration = 100;
export const foods = ['Pea', 'Pork', 'Yam'];
export const sauces = ['Soy', 'Chili', 'Lime'];
export const steam = [6, 8, 10];
export const hot = 2.5;
export const scorch = 6;

export const nights = [
  { name: 'First light', goal: 65, tip: 'Fill the three steamers, lift when hot, then tap the sauce on a matching ticket.' },
  { name: 'Orchid lane', goal: 75, tip: 'Purple yam takes 10s. Serve in the first 2.5s after cooking for +2.' },
  { name: 'The last tram', goal: 85, tip: 'Express tickets pay +3. These guests only wait 15 seconds.' },
  { name: 'Citrus pier', goal: 90, tip: 'Lime is on the menu. Check the sauce before sending.' },
  { name: 'Ferry lights', goal: 100, tip: 'Expect more yam. The next ticket can help you cook ahead.' },
  { name: 'Night train', goal: 110, tip: 'Half the queue is in a hurry. Prioritize express tickets.' },
  { name: 'Lantern parade', goal: 120, tip: 'Shorter queues of patience tonight. Serve fast to keep the tips coming.' },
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
  tips: number;
  express: number;
  missed: number;
  burnt: number;
}
export interface Shift extends Result {
  seed: number;
  day: number;
  time: number;
  orders: Order[];
  next: number;
  pots: (Basket | null)[];
  plate: Basket | null;
}

export function ticket(seed: number, day: number, id: number, arrived: number): Order {
  let n = (seed + day * 65537 + id * 1877) | 0;
  function roll() {
    n = (n + 0x6d2b79f5) | 0;
    let h = Math.imul(n ^ n >>> 15, n | 1);
    h ^= h + Math.imul(h ^ h >>> 7, h | 61);
    return ((h ^ h >>> 14) >>> 0) / 4294967296;
  }
  const food = Math.floor(roll() * (day === 0 ? 2 : day === 4 ? 4 : 3));
  const sauce = Math.floor(roll() * (day < 3 ? 2 : 3));
  const express = day >= 2 && roll() < (day === 5 ? .5 : .3);
  const patience = express ? 15 : [34, 30, 28, 26, 24, 24, 19][day]!;
  return { food: Math.min(food, 2), sauce, express, arrived, due: arrived + patience, id, face: Math.floor(roll() * 6) };
}

export function open(seed: number, day: number): Shift {
  return {
    seed, day, time: 0, next: 4, pots: [null, null, null], plate: null,
    orders: Array.from({ length: 4 }, (_, i) => ticket(seed, day, i, 0)),
    coins: 0, sold: 0, tips: 0, express: 0, missed: 0, burnt: 0,
  };
}

export function result({ coins, sold, tips, express, missed, burnt }: Shift): Result {
  return { coins, sold, tips, express, missed, burnt };
}

export type Action = { kind: 'fill'; food: number; pot?: number }
  | { kind: 'lift'; pot: number } | { kind: 'serve'; sauce: number } | { kind: 'discard' };
export interface Reaction {
  kind: 'fill' | 'lift' | 'serve' | 'discard' | 'block' | 'ready' | 'burn' | 'miss';
  text: string;
  pot?: number;
  food?: number;
  seat?: number;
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
      cues.push({ kind: 'burn', text: 'Burnt! Tap the black basket to clear it.', pot });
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

export function act(s: Shift, a: Action): Reaction {
  const block = (text: string): Reaction => ({ kind: 'block', text });
  if (s.time >= duration) return block('Service has ended.');
  switch (a.kind) {
    case 'fill': {
      const food = a.food;
      if (s.day === 0 && food === 2) return block('Yam arrives tomorrow.');
      const pot = a.pot ?? s.pots.indexOf(null);
      if (pot < 0 || s.pots[pot] !== null) return block('Basket busy. Lift a hot bao first.');
      s.pots[pot] = { food, ready: s.time + steam[food]! };
      return { kind: 'fill', pot, food, text: foods[food] + ' steaming in basket ' + (pot + 1) + '.' };
    }
    case 'lift': {
      const { pot } = a;
      const basket = s.pots[pot];
      if (!basket) return block('Choose a filling below to start cooking.');
      if (s.time < basket.ready) return block('Still steaming. Wait for Hot.');
      if (s.time >= basket.ready + scorch) {
        s.pots[pot] = null;
        return { kind: 'discard', pot, text: 'Basket cleared.' };
      }
      if (s.plate) return block('Sauce or discard your plated bao first.');
      s.plate = basket;
      s.pots[pot] = null;
      return { kind: 'lift', pot, food: basket.food, text: 'Pick a sauce for ' + foods[basket.food] + '.' };
    }
    case 'serve': {
      if (!s.plate) return block('Lift a hot bao before adding sauce.');
      const { food, ready } = s.plate;
      const order = match(s, food, a.sauce);
      if (!order) return block('No ' + foods[food] + ' + ' + sauces[a.sauce] + ' ticket. Try another sauce.');
      const tip = s.time < ready + hot;
      const price = 3 + (tip ? 2 : 0) + (order.express ? 3 : 0);
      s.coins += price;
      s.tips += Number(tip);
      s.express += Number(order.express);
      s.sold++;
      const seat = s.orders.indexOf(order);
      replace(s, seat);
      s.plate = null;
      return { kind: 'serve', seat, food, text: '+' + price + (tip ? ' Hot' : '') + (order.express ? ' express' : '') + ' · ' + foods[food] + ' with ' + sauces[a.sauce] };
    }
    case 'discard':
      if (!s.plate) return block('Your plate is empty.');
      s.plate = null;
      return { kind: 'discard', text: 'Plate cleared.' };
  }
}

export const stamps = (history: Result[]) => history.filter((r, i) => r.coins >= nights[i]!.goal).length;
