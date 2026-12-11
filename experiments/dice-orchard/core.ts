export const DAYS = 6;
export const PICKS = 4;
export const CROW_LIMIT = 3;
export const GOAL = 80;
export const FACES = ['apple', 'apple', 'pear', 'pear', 'plum', 'crow'] as const;
export type Face = (typeof FACES)[number];
export type BasketSize = 3 | 5;
export type EndReason = 'banked' | 'full' | 'crows';
export type Action = { type: 'pick'; dice: BasketSize } | { type: 'bank' } | { type: 'next' };

export const fruit = {
  apple: { name: 'Apple', value: 1 },
  pear: { name: 'Pear', value: 2 },
  plum: { name: 'Plum', value: 3 },
  crow: { name: 'Crow', value: 0 },
} as const;

export interface DayResult {
  day: number;
  score: number;
  lost: number;
  picks: number;
  crows: number;
  reason: EndReason;
}

export interface Game {
  seed: number;
  random: number;
  day: number;
  picks: number;
  crows: number;
  haul: number;
  dice: Face[];
  lastGain: number;
  status: 'playing' | 'day-over' | 'finished';
  results: DayResult[];
}

export function createGame(seed: number): Game {
  const normalized = Number.isFinite(seed) ? seed >>> 0 : 1;
  return {
    seed: normalized, random: normalized, day: 1, picks: 0, crows: 0,
    haul: 0, dice: [], lastGain: 0, status: 'playing', results: [],
  };
}

// Mulberry32: deterministic game randomness, with no wall-clock dependency.
function draw(random: number): { random: number; face: Face } {
  const next = (random + 0x6d2b79f5) >>> 0;
  let value = Math.imul(next ^ (next >>> 15), next | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  const unit = ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  return { random: next, face: FACES[Math.floor(unit * 6)] ?? 'apple' };
}

export function total(game: Game): number {
  return game.results.reduce((sum, day) => sum + day.score, 0);
}

function endDay(game: Game, reason: EndReason): Game {
  const busted = reason === 'crows';
  return {
    ...game,
    haul: busted ? 0 : game.haul,
    status: game.day === DAYS ? 'finished' : 'day-over',
    results: [...game.results, {
      day: game.day, score: busted ? 0 : game.haul, lost: busted ? game.haul : 0,
      picks: game.picks, crows: game.crows, reason,
    }],
  };
}

export function act(game: Game, action: Action): Game {
  if (action.type === 'next') {
    if (game.status !== 'day-over') return game;
    return {
      ...game, day: game.day + 1, picks: 0, crows: 0, haul: 0,
      dice: [], lastGain: 0, status: 'playing',
    };
  }
  if (game.status !== 'playing') return game;
  if (action.type === 'bank') {
    return game.picks > 0 ? endDay(game, 'banked') : game;
  }
  if (action.dice !== 3 && action.dice !== 5) return game;
  const dice: Face[] = [];
  let random = game.random;
  for (let index = 0; index < action.dice; index++) {
    const drawn = draw(random);
    random = drawn.random;
    dice.push(drawn.face);
  }
  const lastGain = dice.reduce((sum, face) => sum + fruit[face].value, 0);
  const next: Game = {
    ...game, random, dice, lastGain, picks: game.picks + 1,
    crows: game.crows + dice.filter((face) => face === 'crow').length,
    haul: game.haul + lastGain,
  };
  if (next.crows >= CROW_LIMIT) return endDay(next, 'crows');
  return next.picks === PICKS ? endDay(next, 'full') : next;
}

/** Exact probability of reaching three accumulated crows on the next pick. */
export function bustChance(crows: number, dice: BasketSize): number {
  if (crows >= CROW_LIMIT) return 1;
  let bust = 0;
  for (let encoded = 0; encoded < 6 ** dice; encoded++) {
    let value = encoded;
    let count = crows;
    for (let index = 0; index < dice; index++) {
      if (value % 6 === 5) count++;
      value = Math.floor(value / 6);
    }
    if (count >= CROW_LIMIT) bust++;
  }
  return bust / 6 ** dice;
}

export function snapshot(game: Game): string {
  return `Day ${game.day}/${DAYS} | ${game.status} | pick ${game.picks}/${PICKS} | crows ${game.crows}/${CROW_LIMIT} | basket ${game.haul} | stall ${total(game)} | ${game.dice.join(',')}`;
}
