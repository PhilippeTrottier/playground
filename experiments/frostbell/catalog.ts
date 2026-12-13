import { random, shuffled } from './board.ts';

export const FINAL = 18;
export const LIFE = 24;
export const CAPITAL = 78;
export const PLANS = ['fir', 'prism', 'stove', 'candle', 'chime', 'star', 'carousel', 'clock'] as const;
export type Plan = typeof PLANS[number];
export type Kind = Plan | 'cane';
export interface Design {
  title: string;
  color: string;
  cost: number;
  range: number;
  hit: number;
  period: number;
  effect: string;
}

export const DESIGNS: Record<Kind, Design> = {
  cane: { title: 'Candy cane', color: '#ee506b', cost: 15, range: 3.45, hit: 4, period: .85,
    effect: 'Simple single hits. An inexpensive way to extend a wall.' },
  fir: { title: 'Frost fir', color: '#15998a', cost: 27, range: 3.4, hit: 5.4, period: 1.3,
    effect: 'Chills a small group for 2s. Slows by 30% and primes your bell.' },
  prism: { title: 'Icicle', color: '#4fa6ff', cost: 32, range: 4.45, hit: 11.5, period: 1.1,
    effect: 'Deals 75% extra to chilled toys. Every third hit chills for 3s.' },
  stove: { title: 'Hearth', color: '#ed6d24', cost: 34, range: 3.7, hit: 10, period: 2,
    effect: 'Hits a group in a 1.65 radius. Burns each for 75% more over 3s.' },
  candle: { title: 'Candle', color: '#ffad27', cost: 30, range: 4.95, hit: 4.85, period: 1.05,
    effect: 'Seeks the strongest. Adds a burn worth 135% over 3s. Burns stack.' },
  chime: { title: 'Chimes', color: '#9a73e7', cost: 35, range: 3.9, hit: 7.75, period: 1.25,
    effect: 'Arcs to 3 toys, or 5 if the first is marked. Double damage with no jumps.' },
  star: { title: 'North star', color: '#ffce43', cost: 28, range: 4.6, hit: 7, period: .95,
    effect: 'Spreads 4s marks. Marked toys take 45% extra tower damage and lose armor.' },
  carousel: { title: 'Carousel', color: '#ee63b4', cost: 32, range: 2.95, hit: 11.5, period: 1.45,
    effect: 'Sweeps every toy in reach. Deals double damage to burning toys.' },
  clock: { title: 'Cuckoo', color: '#44ba78', cost: 33, range: 4.05, hit: 4, period: .45,
    effect: 'Seeks the strongest. Each consecutive hit builds 18% damage, up to +108%.' },
};

export const PERKS = {
  rime: ['Deep winter', 'Chill lasts twice as long. Your stars also chill for 1.5s.'],
  crack: ['Thin ice', 'Towers deal 45% more damage to chilled toys.'],
  flint: ['Hot sparks', 'Your stars set toys on fire for 3s, adding 50% damage.'],
  coal: ['Coal sack', 'All burns deal double damage.'],
  lantern: ['Procession', 'Burning toys take 45% more damage from towers.'],
  ribbon: ['Red ribbon', 'Marks add 90% tower damage instead of 45% and last twice as long.'],
  boots: ['Silver skates', 'Vault every 2.2s instead of 3.5s and deal double trail damage.'],
  gong: ['Cathedral', 'Your bell takes 6 hits instead of 9 and reaches a cell farther.'],
  flare: ['Starfall', 'Your stars deal 35% more direct damage and strike a second nearby toy for half.'],
  tinsel: ['Tinsel', 'Candy canes deal 55% more damage and mark toys for 2s.'],
  lens: ['Spyglass', 'All towers gain 1 cell of range.'],
  trim: ['Gold leaf', 'Max-level towers do 35% more damage.'],
  cookie: ['Sugar rush', 'Your bell and vault chill for 4s. Bell strikes deal 50% more damage.'],
  bank: ['Compound', 'Earn 16% interest up to 20 coins each night instead of 10% up to 12.'],
  pocket: ['Stocking', 'Gain 60 coins and restore up to 6 tree health now.'],
  aurora: ['First light', 'Towers deal 55% more damage while the target has over half health.'],
  midnight: ['Midnight', 'Towers deal 55% more damage while the target has under half health.'],
  braid: ['Braided cord', 'Every tower hit on a marked toy adds 3% of a bell charge bar.'],
} as const;
export type Perk = keyof typeof PERKS;
export type Find = Perk | Plan;
export const isPlan = (key: Find): key is Plan => key in DESIGNS;
export const title = (key: Find) => isPlan(key) ? DESIGNS[key].title : PERKS[key][0];
export const details = (key: Find) => isPlan(key) ? DESIGNS[key].effect : PERKS[key][1];

export const PLAN_WAVES = [1, 5, 9, 13];
export const PERK_WAVES = [2, 4, 7, 10, 12, 15, 17];

export function offers(seed: number, wave: number, picks: readonly Find[]): Find[] {
  const plan = PLAN_WAVES.includes(wave);
  if (!plan && !PERK_WAVES.includes(wave)) return [];
  if (plan) {
    const start = PLAN_WAVES.indexOf(wave) * 2;
    return shuffled(PLANS, random(seed ^ 0x212d484)).slice(start, start + 2);
  }
  const stock = Object.keys(PERKS) as Perk[];
  return shuffled(stock.filter(key => !picks.includes(key) && (key !== 'bank' || wave <= 10)),
    random(seed ^ (wave * 0x72fe5))).slice(0, 3);
}

export const SEALS = {
  frost: ['Frost', '×2.4 against chilled toys'],
  ember: ['Ember', '×2.4 against burning toys'],
  fox: ['Fox', '×2 near you (within 3 cells)'],
  bend: ['Bend', '×2.6 for two cells after a turn'],
} as const;
export type Seal = keyof typeof SEALS;

export function stamp(seed: number, kind: Kind): Seal | null {
  if (kind === 'cane') return null;
  const types: Seal[] = ['frost', 'ember', 'fox', 'bend'];
  const varied = shuffled([...types, ...types], random(seed ^ 0x177ad06));
  return varied[PLANS.indexOf(kind)]!;
}

export const TINT: Record<Seal, string> = { frost: '#65dcff', ember: '#ff8452', fox: '#59e7a4', bend: '#eb95ff' };
export function tint(seed: number, perk: Perk): Seal {
  const types: Seal[] = ['frost', 'ember', 'fox', 'bend'];
  const order = shuffled(Object.keys(PERKS), random(seed ^ 0x2d4384));
  return types[order.indexOf(perk) % types.length]!;
}
export function harmony(seed: number, kind: Kind, picks: readonly Find[]) {
  const seal = stamp(seed, kind);
  if (!seal) return 1;
  return 1 + picks.filter(p => !isPlan(p) && tint(seed, p) === seal).length;
}

export function price(kind: Kind, level: number) {
  return Math.round(DESIGNS[kind].cost * (level === 1 ? 1 : level === 2 ? 1.15 : 1.75));
}
export const power = (level: number) => .32 * (level === 1 ? 1 : level === 2 ? 2.2 : 4.25);
export function attack(seed: number, kind: Kind, level: number, picks: readonly Find[]) {
  return DESIGNS[kind].hit * power(level) * (kind === 'cane' ? 2 : harmony(seed, kind, picks))
    * (level === 3 && picks.includes('trim') ? 1.35 : 1)
    * (kind === 'cane' && picks.includes('tinsel') ? 1.55 : 1);
}
export const radius = (kind: Kind, level: number, picks: readonly Find[]) =>
  DESIGNS[kind].range + (level - 1) * .42 + (picks.includes('lens') ? 1 : 0);
export const interest = (gold: number, picks: readonly Find[]) =>
  picks.includes('bank') ? Math.min(20, Math.floor(gold * .16)) : Math.min(12, Math.floor(gold * .1));
export const wage = (wave: number) => 32 + wave;
export const hitPower = (wave: number) => .45 + (wave - 1) * .1 + (wave - 1) ** 2 * .05;
export const chargeCost = (picks: readonly Find[]) => picks.includes('gong') ? 6 : 9;
export const bellRange = (picks: readonly Find[]) => picks.includes('gong') ? 4.4 : 3.4;
export const CAST_RANGE = 5.7;
