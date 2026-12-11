export const DAYS = 6;
export const ROLLS = 4;
export const CROW_LIMIT = 3;
export const GOAL = 160;
export const FACES = ['apple', 'apple', 'pear', 'pear', 'plum', 'crow'] as const;
export type Face = (typeof FACES)[number];
export type FruitFace = Exclude<Face, 'crow'>;
export type EndReason = 'banked' | 'full' | 'crows';
export type Action = { type: 'roll' } | { type: 'hold'; index: number } | { type: 'bank' } | { type: 'next' };
export const fruit = {
  apple: { name: 'Apple', value: 1 },
  pear: { name: 'Pear', value: 2 },
  plum: { name: 'Plum', value: 3 },
  crow: { name: 'Crow', value: 0 },
} as const;

export const ORDERS = [
  { id: 'apples', title: 'Apple delivery', text: '3 apples', bonus: 8 },
  { id: 'pears', title: 'Pear delivery', text: '3 pears', bonus: 8 },
  { id: 'plums', title: 'Plum delivery', text: '2 plums', bonus: 10 },
  { id: 'mixed', title: 'Mixed delivery', text: 'Every fruit type', bonus: 7 },
  { id: 'pairs', title: 'Paired delivery', text: '2 different pairs', bonus: 8 },
  { id: 'full', title: 'Full delivery', text: '5 fruit dice', bonus: 6 },
] as const;
export type Order = (typeof ORDERS)[number];
export interface HandScore { base: number; combo: string; bonus: number; order: number; total: number; counts: Record<FruitFace, number> }
export interface DayResult { day: number; score: number; lost: number; rolls: number; crows: number; reason: EndReason; combo: string; order: boolean }
export interface Game {
  seed: number; random: number; day: number; rolls: number; dice: Face[]; held: boolean[];
  orders: Order[]; status: 'playing' | 'day-over' | 'finished'; results: DayResult[];
}

function draw(random: number): { random: number; unit: number } {
  const next = (random + 0x6d2b79f5) >>> 0;
  let value = Math.imul(next ^ (next >>> 15), next | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return { random: next, unit: ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296 };
}
export function createGame(seed: number): Game {
  const normalized = Number.isFinite(seed) ? seed >>> 0 : 1;
  let random = normalized;
  const orders: Order[] = [...ORDERS];
  for (let index = orders.length - 1; index > 0; index--) {
    const drawn = draw(random); random = drawn.random;
    const other = Math.floor(drawn.unit * (index + 1));
    [orders[index], orders[other]] = [orders[other]!, orders[index]!];
  }
  return { seed: normalized, random, day: 1, rolls: 0, dice: [], held: [], orders, status: 'playing', results: [] };
}
export function currentOrder(game: Game): Order { return game.orders[game.day - 1] ?? ORDERS[0]; }
export function crowCount(game: Game): number { return game.dice.filter(face => face === 'crow').length; }
export function rollIndices(game: Game): number[] {
  return game.rolls === 0 ? [0, 1, 2, 3, 4] : game.dice.flatMap((face, index) => face !== 'crow' && !game.held[index] ? [index] : []);
}
export function scoreHand(dice: readonly Face[], order: Order): HandScore {
  const counts = { apple: 0, pear: 0, plum: 0 };
  for (const face of dice) if (face !== 'crow') counts[face]++;
  const groups = Object.values(counts).sort((a, b) => b - a);
  const max = groups[0] ?? 0;
  let combo = 'Single fruit'; let bonus = 0;
  if (max === 5) { combo = 'Five of a kind'; bonus = 40; }
  else if (max === 4) { combo = 'Four of a kind'; bonus = 24; }
  else if (max === 3 && groups[1] === 2) { combo = 'Full house'; bonus = 22; }
  else if (max === 3) { combo = 'Three of a kind'; bonus = 12; }
  else if (groups[0] === 2 && groups[1] === 2) { combo = 'Two pairs'; bonus = 12; }
  else if (Object.values(counts).every(count => count > 0)) { combo = 'Fruit trio'; bonus = 8; }
  else if (max === 2) { combo = 'One pair'; bonus = 4; }
  const base = counts.apple + counts.pear * 2 + counts.plum * 3;
  const met = order.id === 'apples' ? counts.apple >= 3 : order.id === 'pears' ? counts.pear >= 3
    : order.id === 'plums' ? counts.plum >= 2 : order.id === 'mixed' ? Object.values(counts).every(count => count > 0)
      : order.id === 'pairs' ? groups[0]! >= 2 && groups[1]! >= 2 : dice.length === 5 && !dice.includes('crow');
  const orderBonus = met ? order.bonus : 0;
  return { base, combo, bonus, order: orderBonus, total: base + bonus + orderBonus, counts };
}
export function total(game: Game): number { return game.results.reduce((sum, day) => sum + day.score, 0); }
function endDay(game: Game, reason: EndReason): Game {
  const hand = scoreHand(game.dice, currentOrder(game));
  return { ...game, status: game.day === DAYS ? 'finished' : 'day-over', results: [...game.results, {
    day: game.day, score: reason === 'crows' ? 0 : hand.total, lost: reason === 'crows' ? hand.total : 0,
    rolls: game.rolls, crows: crowCount(game), reason, combo: hand.combo, order: hand.order > 0 && reason !== 'crows',
  }] };
}
export function act(game: Game, action: Action): Game {
  if (action.type === 'next') {
    return game.status !== 'day-over' ? game : { ...game, day: game.day + 1, rolls: 0, dice: [], held: [], status: 'playing' };
  }
  if (game.status !== 'playing') return game;
  if (action.type === 'hold') {
    const { index } = action;
    if (!Number.isInteger(index) || index < 0 || index >= game.dice.length || game.dice[index] === 'crow') return game;
    return { ...game, held: game.dice.map((_, i) => i === index ? !game.held[i] : !!game.held[i]) };
  }
  if (action.type === 'bank') return game.rolls ? endDay(game, 'banked') : game;
  const indices = rollIndices(game);
  if (!indices.length) return game;
  const dice = [...game.dice]; let random = game.random;
  for (const index of indices) {
    const drawn = draw(random); random = drawn.random;
    dice[index] = FACES[Math.floor(drawn.unit * 6)] ?? 'apple';
  }
  const next: Game = { ...game, dice, random, rolls: game.rolls + 1, held: dice.map((_, i) => !!game.held[i]) };
  if (crowCount(next) >= CROW_LIMIT) return endDay(next, 'crows');
  return next.rolls === ROLLS ? endDay(next, 'full') : next;
}
/** Exact next-roll loss risk. Locked crows remain, only unheld fruit is rolled. */
export function bustChance(crows: number, count: number): number {
  if (crows >= CROW_LIMIT) return 1;
  let probability = 0;
  for (let mask = 0; mask < 2 ** count; mask++) {
    let added = 0;
    for (let bit = 0; bit < count; bit++) if (mask & (1 << bit)) added++;
    if (crows + added >= CROW_LIMIT) probability += (1 / 6) ** added * (5 / 6) ** (count - added);
  }
  return probability;
}
export function snapshot(game: Game): string {
  return `Day ${game.day}/${DAYS} | ${game.status} | roll ${game.rolls}/${ROLLS} | crows ${crowCount(game)}/3 | hand ${scoreHand(game.dice, currentOrder(game)).total} | market ${total(game)} | ${game.dice.map((face, i) => `${face}${game.held[i] ? '*' : ''}`).join(',')}`;
}
